// Supabase Edge Function: handoff-to-onboarding
// HR/admin selects accepted referrals; this reads each candidate's details
// from the form answers and queues them in the onboarding app (it creates no
// login and sends no email — onboarding HR finishes that). Runs with the
// service-role key because accepted referrals are read-only for normal users.
//
// Secrets (supabase secrets set ...):
//   ONBOARDING_URL     e.g. https://your-onboarding-app.vercel.app   (no trailing slash)
//   ONBOARDING_SECRET  same value as REFERRAL_INTEGRATION_SECRET in the onboarding app

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// The form questions are editable by HR, so look an answer up by its key first,
// then by its label snapshot. Returns '' when the form has no such answer.
// deno-lint-ignore no-explicit-any
function pick(answers: Record<string, any>, keys: string[], labels: string[]): string {
  const text = (v: unknown) => (v == null ? '' : String(v).trim())
  for (const k of keys) {
    const a = answers[k]
    const v = text(a && typeof a === 'object' && 'value' in a ? a.value : a)
    if (v) return v
  }
  for (const a of Object.values(answers)) {
    if (a && typeof a === 'object' && labels.includes(text((a as { label?: unknown }).label).toLowerCase())) {
      const v = text((a as { value?: unknown }).value)
      if (v) return v
    }
  }
  return ''
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const onboardingUrl = Deno.env.get('ONBOARDING_URL')
    const onboardingSecret = Deno.env.get('ONBOARDING_SECRET')
    if (!onboardingUrl || !onboardingSecret) {
      return json({ error: 'ONBOARDING_URL / ONBOARDING_SECRET are not set on this function' }, 500)
    }

    // 1. Who is calling? Must be HR or admin.
    const callerClient = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser()
    if (callerErr || !caller) return json({ error: 'Not authenticated' }, 401)

    const { data: callerProfile } = await callerClient
      .from('profiles').select('role, full_name').eq('id', caller.id).single()
    if (!['hr', 'admin'].includes(callerProfile?.role)) {
      return json({ error: 'Only HR can send applicants to onboarding' }, 403)
    }

    // 2. Which referrals?
    const { referral_ids } = await req.json()
    if (!Array.isArray(referral_ids) || referral_ids.length === 0 || referral_ids.length > 100) {
      return json({ error: 'Select between 1 and 100 applications' }, 400)
    }

    const admin = createClient(url, service)
    const { data: referrals, error: loadErr } = await admin
      .from('referrals')
      .select('*, referrer:referred_by(full_name)')
      .in('id', referral_ids)
    if (loadErr) return json({ error: loadErr.message }, 400)

    const results: { referral_id: string; name?: string; status: string; missing?: string[]; error?: string }[] = []
    const toSend = []
    for (const r of referrals ?? []) {
      if (r.stage !== 'accepted') {
        results.push({ referral_id: r.id, name: r.candidate_name, status: 'skipped', error: 'Not accepted yet' })
        continue
      }
      if (r.onboarding_sent_at) {
        results.push({ referral_id: r.id, name: r.candidate_name, status: 'already_sent' })
        continue
      }
      const a = (r.answers && typeof r.answers === 'object' ? r.answers : {}) as Record<string, unknown>
      const candidate = {
        referral_id: r.id,
        full_name: r.candidate_name,
        email: pick(a, ['oje_email'], ['email address', 'candidate email']) || r.candidate_email || '',
        phone: pick(a, ['iv_contact'], ['contact #', 'phone']) || r.candidate_phone || '',
        cnic: pick(a, ['iv_cnic'], ['cnic']),
        position: r.position || pick(a, ['iv_position'], ['position']),
        employment_type: pick(a, ['iv_employment_type'], ['full time / part time']),
        branch: r.branch || r.assigned_branch || '',
        referred_by_name: r.referrer?.full_name ?? '',
        sent_by_name: callerProfile?.full_name ?? '',
      }
      toSend.push({ candidate, missing: ['email', 'phone', 'cnic', 'position'].filter((k) => !(candidate as Record<string, string>)[k]) })
    }

    if (toSend.length > 0) {
      // 3. Push the batch to onboarding.
      let resp: Response
      try {
        resp = await fetch(`${onboardingUrl}/api/integrations/referral-intake`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-integration-secret': onboardingSecret },
          body: JSON.stringify({ candidates: toSend.map((t) => t.candidate) }),
        })
      } catch (e) {
        return json({ error: `Could not reach the onboarding app: ${String(e?.message ?? e)}` }, 502)
      }
      const body = await resp.json().catch(() => null)
      if (!resp.ok || !Array.isArray(body?.results)) {
        return json({ error: `Onboarding app refused the request: ${body?.error ?? resp.status}` }, 502)
      }

      // 4. Mark what went through (already_sent = a retry after a partial failure).
      const outcome = new Map<string, { status: string; error?: string }>(
        body.results.map((x: { referral_id: string; status: string; error?: string }) => [x.referral_id, x]),
      )
      for (const t of toSend) {
        const o = outcome.get(t.candidate.referral_id) ?? { status: 'error', error: 'No answer from onboarding' }
        if (o.status === 'created' || o.status === 'already_sent') {
          await admin.from('referrals')
            .update({ onboarding_sent_at: new Date().toISOString(), onboarding_sent_by: caller.id })
            .eq('id', t.candidate.referral_id)
          if (o.status === 'created') {
            await admin.from('referral_events').insert({
              referral_id: t.candidate.referral_id, actor_id: caller.id,
              from_stage: 'accepted', to_stage: 'accepted', note: 'Sent to onboarding',
            })
          }
        }
        results.push({
          referral_id: t.candidate.referral_id, name: t.candidate.full_name,
          status: o.status, error: o.error, missing: o.status === 'created' ? t.missing : undefined,
        })
      }
    }

    return json({ results }, 200)
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, 500)
  }
})

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  })
}

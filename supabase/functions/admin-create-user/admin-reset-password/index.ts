// Supabase Edge Function: admin-reset-password
// Lets an authenticated admin set a new password for any existing user.
// Holds the service-role key server-side (never exposed to the browser).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

    // 1. Identify the caller from their JWT
    const authHeader = req.headers.get('Authorization') ?? ''
    const callerClient = createClient(url, anon, {
      global: { headers: { Authorization: authHeader } },
    })
    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser()
    if (callerErr || !caller) {
      return json({ error: 'Not authenticated' }, 401)
    }

    // 2. Verify the caller is an admin
    const { data: callerProfile } = await callerClient
      .from('profiles').select('role').eq('id', caller.id).single()
    if (callerProfile?.role !== 'admin') {
      return json({ error: 'Only admins can reset passwords' }, 403)
    }

    // 3. Validate input
    const { user_id, new_password, force_change } = await req.json()
    if (!user_id || !new_password) {
      return json({ error: 'user_id and new_password are required' }, 400)
    }
    if (String(new_password).length < 6) {
      return json({ error: 'Password must be at least 6 characters' }, 400)
    }

    // 4. Reset the password with the service-role key
    const admin = createClient(url, service)
    const { data, error } = await admin.auth.admin.updateUserById(user_id, {
      password: new_password,
    })
    if (error) return json({ error: error.message }, 400)

    // 5. By default, force the user to change it again on next login —
    // same behavior as a fresh admin-created account. Pass force_change: false
    // to skip this (e.g. if the admin is just restoring a known password).
    if (force_change !== false) {
      await admin
        .from('profiles')
        .update({ must_change_password: true })
        .eq('id', user_id)
    }

    return json({ user: { id: data.user?.id, email: data.user?.email } }, 200)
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

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { SCORE_ID, scoreOf, STAGES } from '../../lib/constants'
import { DynamicField, isEmpty } from '../../components/DynamicField'
import { useFormFields } from '../../hooks/useFormFields'
import { StageBadge, Button, Spinner, Empty, PageHeader } from '../../components/ui'
import { X, Clock, ChevronDown, ChevronUp, UserX } from 'lucide-react'

function OJEForm({ referral, onSubmitted }) {
  const [answers, setAnswers] = useState({})
  const [busy, setBusy]       = useState(false)
  const [err, setErr]         = useState('')
  const [open, setOpen]       = useState(true)
  const setAns = (id) => (val) => setAnswers((a) => ({ ...a, [id]: val }))
  const { oje, loading: fieldsLoading } = useFormFields({ activeOnly: true })
  const values = { ...answers, [SCORE_ID.oje]: scoreOf(oje, answers) }

  async function submit(e) {
    e.preventDefault(); setErr('')
    const missing = oje.find((f) => f.required && f.type !== 'auto_score' && isEmpty(values[f.id]))
    if (missing) return setErr(`Please fill: ${missing.label}`)
    setBusy(true)
    try {
      const ojeSnapshot = {}
      for (const f of oje) {
        const v = values[f.id]
        if (!isEmpty(v)) ojeSnapshot[f.id] = { label: f.label, type: f.type, value: v }
      }
      const { data: current } = await supabase.from('referrals').select('answers').eq('id', referral.id).single()
      const merged = { ...(current?.answers || {}), ...ojeSnapshot }
      const { error } = await supabase.from('referrals')
        .update({ answers: merged, bl_oje_pending: false, stage: 'inbox' })
        .eq('id', referral.id)
      if (error) throw error
      onSubmitted?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <section>
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between font-mono text-xs uppercase tracking-widest text-gray-500 mb-2 hover:text-accent transition">
        <span>OJE Form — fill and send back to HR</span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <form onSubmit={submit} className="ledger-tight p-4 space-y-4">
          {oje.map((f) => <DynamicField key={f.id} field={f} value={values[f.id]} onChange={setAns(f.id)} />)}
          {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}
          <Button type="submit" disabled={busy || fieldsLoading}>{busy ? <Spinner /> : 'Submit OJE & send back to HR'}</Button>
        </form>
      )}
    </section>
  )
}

function InboxDrawer({ referral, onClose, onSubmitted }) {
  const [events, setEvents] = useState([])
  const [busy, setBusy]     = useState(false)
  const [err, setErr]       = useState('')

  useEffect(() => {
    if (!referral) return
    supabase.from('referral_events').select('*, actor:actor_id(full_name)')
      .eq('referral_id', referral.id).order('created_at')
      .then(({ data }) => setEvents(data ?? []))
  }, [referral])

  if (!referral) return null

  const rawAnswers = referral.answers && typeof referral.answers === 'object' ? referral.answers : {}
  const hrEntries  = Object.entries(rawAnswers)
    .filter(([k]) => k !== 'hr_interview')
    .map(([, v]) => v)
    .filter((a) => a && a.label && a.type && a.value != null && a.value !== '')

  async function markNoShow() {
    if (!confirm('Mark as No Show? This will reject the application and notify HR.')) return
    setBusy(true); setErr('')
    try {
      const { error } = await supabase.from('referrals')
        .update({ bl_oje_pending: false, stage: 'rejected', decision_reason: 'No Show' })
        .eq('id', referral.id)
      if (error) throw error


      onSubmitted?.()
      onClose()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 !m-0 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={onClose} />
      <div className="relative w-full max-w-md bg-paper h-full sm:rounded-l-3xl drawer overflow-auto shadow-2xl">

        <div className="sticky top-0 z-10 bg-ink text-paper px-6 py-4 flex items-center justify-between">
          <div>
            <div className="font-display text-lg font-700">{referral.candidate_name}</div>
            <div className="text-white/60 text-sm">Sent to your branch · OJE required</div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={markNoShow} disabled={busy}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-clay bg-white border border-clay/40 hover:bg-clay/10 transition disabled:opacity-50">
              <UserX size={13} />
              {busy ? '…' : 'No Show'}
            </button>
            <button onClick={onClose} className="text-white/70 hover:text-white"><X size={20} /></button>
          </div>
        </div>

        <div className="p-6 space-y-6">

          {/* Status banner */}
          <div className="bg-accent/10 border border-accent/30 px-4 py-3 text-sm text-accent font-medium rounded">
            This candidate was sent to your branch for OJE evaluation. Fill the OJE form below and send back.
          </div>

          {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}

          {/* HR Interview answers */}
          {hrEntries.length > 0 && (
            <section>
              <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2">Interview Details</h3>
              <div className="ledger-tight p-4 space-y-1">
                {hrEntries.map((a, i) => (
                  <div key={i} className="flex justify-between gap-4 py-2 border-b border-line">
                    <span className="font-mono text-xs uppercase tracking-wide text-gray-500 shrink-0">{a.label}</span>
                    <span className="text-sm text-right">{Array.isArray(a.value) ? a.value.join(', ') : String(a.value)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* OJE Form */}
          <OJEForm referral={referral} onSubmitted={() => { onSubmitted?.(); onClose() }} />

          {/* Timeline */}
          {events.length > 0 && (
            <section>
              <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2 flex items-center gap-1.5">
                <Clock size={13} /> Timeline
              </h3>
              <ol className="space-y-2 stagger">
                {events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 text-sm">
                    <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: STAGES[e.to_stage]?.color ?? '#999' }} />
                    <div>
                      <span className="font-medium">{STAGES[e.to_stage]?.label || e.to_stage}</span>
                      {e.note && <span className="text-gray-500"> — {e.note}</span>}
                      <div className="text-xs text-gray-400">{e.actor?.full_name} · {new Date(e.created_at).toLocaleString()}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

export default function BLInbox() {
  const { profile }           = useAuth()
  const [rows, setRows]       = useState([])
  const [loading, setLoading] = useState(true)
  const [sel, setSel]         = useState(null)

  const load = useCallback(async () => {
    if (!profile?.branch) { setLoading(false); return }
    const { data } = await supabase
      .from('referrals')
      .select('*, referrer:referred_by(full_name, branch), claimer:claimed_by(full_name)')
      .eq('initiated_by', 'hr')
      .eq('assigned_branch', profile.branch)
      .eq('bl_oje_pending', true)
      .order('created_at', { ascending: false })
    setRows(data ?? [])
    setLoading(false)
  }, [profile?.branch])

  useEffect(() => {
    load()
    const ch = supabase.channel('bl-inbox-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referrals' }, load)
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [load])

  if (loading) return <div className="grid place-items-center py-20"><Spinner /></div>

  return (
    <div className="space-y-6">
      <PageHeader kicker="Branch leader" title="OJE Inbox" sub="Applications sent for OJE evaluation at your branch." />

      {rows.length === 0
        ? <Empty title="No pending OJE requests" hint="Candidates appear here when they need an on-the-job evaluation." />
        : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 stagger">
            {rows.map((r) => (
              <button key={r.id} onClick={() => setSel(r)}
                className="ledger p-4 text-left hover:border-accent transition">
                <div className="flex justify-between items-start gap-2">
                  <div className="font-display font-700 truncate">{r.candidate_name}</div>
                  <span className="font-mono text-[10px] text-gray-400 shrink-0">{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
                <div className="text-sm text-gray-600 mt-0.5">{r.position || '—'}</div>
                <div className="mt-3 pt-3 border-t border-line flex items-center justify-between text-xs">
                  <span className="bg-accent/10 text-accent font-mono px-2 py-0.5 rounded">OJE Required</span>
                                  </div>
              </button>
            ))}
          </div>
        )
      }

      {sel && <InboxDrawer referral={sel} onClose={() => setSel(null)} onSubmitted={load} />}
    </div>
  )
}

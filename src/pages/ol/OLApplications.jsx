import { Fragment, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { STAGES } from '../../lib/constants'
import { useReferrals } from '../../hooks/useReferrals'
import { StageBadge, Spinner, Empty } from '../../components/ui'

// Steps with their times. Stage names only past the inbox, so HR's notes aren't shown.
function Steps({ id }) {
  const [events, setEvents] = useState(null)
  useEffect(() => {
    supabase.from('referral_events').select('*').eq('referral_id', id).order('created_at')
      .then(({ data }) => setEvents(data ?? []))
  }, [id])
  if (events === null) return <Spinner />
  return (
    <ol className="space-y-1">
      {events.filter(e => e.to_stage === 'inbox' || e.from_stage !== e.to_stage).map(e => (
        <li key={e.id} className="flex gap-3 text-xs">
          <span className="font-mono text-gray-400">{new Date(e.created_at).toLocaleString()}</span>
          <span>{e.to_stage === 'inbox' ? e.note : STAGES[e.to_stage]?.label}</span>
        </li>
      ))}
    </ol>
  )
}

// Read-only: RLS returns only the candidates this OL created.
export default function OLApplications() {
  const { rows, loading } = useReferrals()
  const [open, setOpen] = useState(null)
  if (loading) return <div className="grid place-items-center py-20"><Spinner /></div>

  return (
    <div className="space-y-6">
      <header>
        <div className="font-mono text-xs uppercase tracking-widest text-gray-500">Operations</div>
        <h1 className="font-display text-3xl font-700 mt-1">My candidates</h1>
      </header>

      {rows.length === 0
        ? <Empty title="No candidates yet" hint="Use “Create application” to send one to a branch." />
        : <div className="ledger overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#f0efe9] text-left font-mono text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3">Position</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Sent</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <Fragment key={r.id}>
                  <tr className="border-t border-[#eee]">
                    <td className="px-4 py-3 font-medium">
                      <button className="text-left hover:text-accent underline decoration-dotted" aria-expanded={open === r.id}
                        onClick={() => setOpen(open === r.id ? null : r.id)}>{r.candidate_name}</button>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{r.position || '—'}</td>
                    <td className="px-4 py-3 text-gray-600">{r.assigned_branch}</td>
                    <td className="px-4 py-3">
                      <StageBadge stage={r.bl_oje_pending ? 'sent_to_bl' : r.stage} />
                      {r.decision_reason === 'No Show' && <span className="ml-2 font-mono text-xs text-clay">No Show</span>}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{new Date(r.created_at).toLocaleDateString()}</td>
                  </tr>
                  {open === r.id && <tr><td colSpan={5} className="px-4 pb-3"><Steps id={r.id} /></td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>}
    </div>
  )
}

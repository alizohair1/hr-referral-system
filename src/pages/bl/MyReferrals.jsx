import { useState } from 'react'
import { useReferrals } from '../../hooks/useReferrals'
import { StageBadge, Spinner, Empty, PageHeader } from '../../components/ui'
import ReferralDrawer from '../../components/ReferralDrawer'

export default function MyReferrals() {
  const { rows, loading } = useReferrals()
  const [sel, setSel] = useState(null)
  if (loading) return <div className="grid place-items-center py-20"><Spinner /></div>

  return (
    <div className="space-y-6">
      <PageHeader kicker="All time" title="My referrals" />

      {rows.length === 0
        ? <Empty title="No referrals yet" hint="Use “Refer candidate” to send your first one." />
        : <div className="ledger overflow-hidden">
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead className="bg-soft text-left font-mono text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-4 py-3">Candidate</th>
                  <th className="px-4 py-3 hidden sm:table-cell">Position</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3 hidden md:table-cell">Sent</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} onClick={() => setSel(r)}
                    className="border-t border-line hover:bg-soft cursor-pointer">
                    <td className="px-4 py-3 font-medium">{r.candidate_name}</td>
                    <td className="px-4 py-3 hidden sm:table-cell text-gray-600">{r.position}</td>
                    <td className="px-4 py-3"><StageBadge stage={r.stage} /></td>
                    <td className="px-4 py-3 hidden md:table-cell text-gray-500">{new Date(r.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table></div>
          </div>}

      {sel && <ReferralDrawer referral={sel} onClose={() => setSel(null)} canAct={false} />}
    </div>
  )
}

import { Pot } from './Mascot'

const STEPS = ['Sent', 'Claimed', 'Check', 'Decision', 'Result']
const AT = { inbox: 0, inprocess: 1, background_check: 2, decision_pending: 3, accepted: 4, rejected: 4 }

// where the candidate is right now, with the pot sitting on the current step
export default function Journey({ stage, atBranch }) {
  const i = AT[stage] ?? 0
  const pct = (i / 4) * 100
  const end = stage === 'accepted' ? 'Hired!' : stage === 'rejected' ? 'Closed' : 'Result'
  return (
    <div className="ledger-tight px-6 pt-12 pb-3" aria-label={`Progress: step ${i + 1} of 5`}>
      <div className="relative h-2 rounded-full bg-soft">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: stage === 'rejected' ? '#be1e3c' : '#d9420b' }} />
        <div className="absolute -top-11 -translate-x-1/2 transition-all duration-700" style={{ left: `${pct}%` }}>
          <Pot size={44} mood={stage === 'accepted' ? 'party' : stage === 'rejected' ? 'sleepy' : 'happy'} />
        </div>
      </div>
      <div className="flex justify-between mt-2 text-[10px] font-600 uppercase tracking-wide text-gray-400">
        {STEPS.map((s, n) => (
          <span key={s} className={n <= i ? 'text-ink' : ''}>
            {n === 4 ? end : n === 0 && atBranch ? 'At branch' : s}
          </span>
        ))}
      </div>
    </div>
  )
}

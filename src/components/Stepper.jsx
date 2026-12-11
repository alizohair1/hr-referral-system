import { Check } from 'lucide-react'
import { Pot } from './Mascot'

export default function Stepper({ steps, current }) {
  return (
    <div className="ledger p-4 flex items-center gap-3">
      <Pot size={56} />
      <ol className="flex-1 flex gap-2">
        {steps.map((s, i) => (
          <li key={s} className="flex-1 min-w-0" aria-current={i === current ? 'step' : undefined}>
            <div className="h-2 rounded-full bg-soft overflow-hidden">
              <div className="h-full bg-accent transition-all duration-500" style={{ width: i <= current ? '100%' : '0%' }} />
            </div>
            <div className={`mt-1.5 flex items-center gap-1 text-xs font-600 truncate ${i === current ? 'text-ink' : 'text-gray-400'}`}>
              {i < current && <Check size={12} className="text-moss shrink-0" />}{s}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

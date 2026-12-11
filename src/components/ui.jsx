import { useEffect, useState } from 'react'
import { STAGES } from '../lib/constants'
import { Pot } from './Mascot'

export function StageBadge({ stage }) {
  const s = STAGES[stage] || { label: stage, color: '#6b7280' }
  return (
    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-600 whitespace-nowrap"
      style={{ color: s.color, background: s.color + '17' }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: s.color }} />
      {s.label}
    </span>
  )
}

// numbers count up from zero; anything else (ratios like ∞) is shown as-is
function useCountUp(value) {
  const [n, setN] = useState(0)
  useEffect(() => {
    if (typeof value !== 'number') return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return setN(value)
    let raf, start
    const tick = (t) => {
      start ??= t
      const p = Math.min((t - start) / 800, 1)
      setN(Math.round(value * (1 - (1 - p) ** 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])
  return typeof value === 'number' ? n : value
}

export function Stat({ label, value, accent = '#1d1410', sub }) {
  const shown = useCountUp(value)
  return (
    <div className="ledger relative overflow-hidden p-5">
      <div className="absolute -right-6 -top-6 w-20 h-20 rounded-full" style={{ background: accent, opacity: 0.08 }} />
      <div className="text-xs font-600 uppercase tracking-wider text-gray-500">{label}</div>
      <div className="font-display text-4xl sm:text-5xl font-800 mt-2" style={{ color: accent }}>{shown}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  )
}

export function Button({ children, variant = 'primary', className = '', ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-600 rounded-full transition duration-200 hover:-translate-y-0.5 active:translate-y-0 active:scale-95 disabled:opacity-50 disabled:pointer-events-none'
  const styles = {
    primary: 'bg-accent text-white shadow-lg shadow-accent/30 hover:shadow-xl hover:shadow-accent/40',
    ghost: 'bg-white text-ink border border-line hover:border-ink',
    accept: 'bg-moss text-white shadow-lg shadow-moss/25',
    reject: 'bg-clay text-white shadow-lg shadow-clay/25',
  }
  return <button className={`${base} ${styles[variant]} ${className}`} {...props}>{children}</button>
}

export function Field({ label, children, required }) {
  return (
    <label className="block">
      <span className="text-sm font-600 text-ink/80">
        {label}{required && <span className="text-clay"> *</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

export const inputCls =
  'w-full px-3.5 py-2.5 bg-white border border-line rounded-xl text-sm transition focus:outline-none focus:border-accent focus:ring-4 focus:ring-accent/15'

// three bouncing dots, in the surrounding text colour so it works on any button
export function Spinner() {
  return (
    <span className="inline-flex items-center gap-1 h-5" role="status" aria-label="Loading">
      {[0, 1, 2].map((i) => (
        <span key={i} className="w-2 h-2 rounded-full bg-current" style={{ animation: `hop .9s ${i * 0.12}s infinite` }} />
      ))}
    </span>
  )
}

export function Empty({ title, hint }) {
  return (
    <div className="ledger p-10 text-center pop">
      <div className="flex justify-center mb-3"><Pot size={130} mood="sleepy" /></div>
      <div className="font-display text-xl font-700">{title}</div>
      {hint && <div className="text-sm text-gray-500 mt-1">{hint}</div>}
    </div>
  )
}

export function PageHeader({ kicker, title, sub, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 rise">
      <div>
        <div className="text-xs font-700 uppercase tracking-[0.18em] text-accent">{kicker}</div>
        <h1 className="font-display text-3xl sm:text-4xl font-800 mt-1">{title}</h1>
        {sub && <p className="text-sm text-gray-500 mt-1">{sub}</p>}
      </div>
      {children}
    </header>
  )
}

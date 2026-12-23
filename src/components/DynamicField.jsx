import { Field, inputCls } from './ui'
import { formatCnic } from '../lib/constants'

export const isEmpty = (v) => v == null || v === '' || v === 0 || (Array.isArray(v) && v.length === 0)

// Renders one form question as an input bound to value/onChange.
export function DynamicField({ field, value, onChange }) {
  const opts = Array.isArray(field.options) ? field.options : []
  const common = { className: inputCls, required: field.required }
  const type = field.type || field.field_type

  // groups of buttons/checkboxes can't sit inside a <label>: clicking the text would press the first one
  const group = (control) => (
    <div role="group" aria-label={field.label}>
      <div className="text-sm font-600 text-ink/80 mb-1.5">{field.label}{field.required && <span className="text-clay"> *</span>}</div>
      {control}
    </div>
  )

  if (type === 'auto_score') return (
    <div>
      <div className="text-sm font-600 text-ink/80 mb-1.5">{field.label}</div>
      <div className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${value ? 'bg-moss/10 border-moss/30' : 'bg-soft border-line'}`}>
        <span className={`font-display text-2xl font-700 ${value ? 'text-moss' : 'text-gray-300'}`}>{value || '—'}</span>
        <span className="text-sm text-gray-500">auto-calculated from the ratings</span>
      </div>
    </div>
  )

  if (type === 'rating') return group(
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} aria-pressed={value === n}
          className={`w-9 h-9 rounded-lg border text-sm font-mono font-600 transition active:scale-90
            ${value >= n ? 'bg-accent text-white border-accent' : 'bg-white text-gray-400 border-line hover:border-accent hover:text-accent'}`}>
          {n}
        </button>
      ))}
      {value > 0 && <button type="button" onClick={() => onChange(0)} className="ml-2 text-xs text-gray-400 hover:text-clay underline">clear</button>}
    </div>
  )

  if (type === 'checkboxes') {
    const arr = Array.isArray(value) ? value : []
    const toggle = (o) => onChange(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])
    return group(
      <div className="space-y-1.5">
        {opts.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={arr.includes(o)} onChange={() => toggle(o)} />
            {o}
          </label>
        ))}
      </div>
    )
  }

  const input = (props) => <input {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
  let control
  if (type === 'long_text') control = <textarea {...common} rows={3} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
  else if (type === 'dropdown' || type === 'yesno') control = (
    <select {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Select…</option>
      {(type === 'yesno' ? ['Yes', 'No'] : opts).map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  )
  else if (type === 'cnic') control = (
    <input {...common} type="text" inputMode="numeric" autoComplete="off" maxLength={15}
      placeholder="12345-1234567-1" pattern="\d{5}-\d{7}-\d" title="13 digits, like 12345-1234567-1"
      value={formatCnic(value)} onChange={(e) => onChange(formatCnic(e.target.value))} />
  )
  // not type="number": its spinner arrows and scroll-wheel stepping change the value by accident,
  // and it drops a CNIC's leading zero. Digits and one dot only.
  else if (type === 'number') control = input({ type: 'text', inputMode: 'decimal', onChange: (e) => onChange(e.target.value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')) })
  else control = input({ type: type === 'date' ? 'date' : 'text' })

  return <Field label={field.label} required={field.required}>{control}</Field>
}

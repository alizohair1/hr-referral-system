import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useFormFields } from '../hooks/useFormFields'
import { FIELD_TYPES } from '../lib/constants'
import { Button, Field, inputCls, Spinner } from './ui'
import { Plus, Trash2, ArrowUp, ArrowDown, Pencil, X, GripVertical } from 'lucide-react'

const BLANK = { form: 'interview', label: '', field_type: 'short_text', required: false, optionsText: '' }

const FORMS = {
  interview: 'Interview form',
  oje:       'OJE form',
  extra:     'Additional questions (branch leader refer form)',
}

// ─── Main FormBuilder ─────────────────────────────────────────────────────────
export default function FormBuilder() {
  const { fields, loading, reload } = useFormFields()
  const [form, setForm] = useState(BLANK)
  const [editingId, setEditingId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const needsOptions = FIELD_TYPES[form.field_type]?.hasOptions
  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  function startEdit(f) {
    setEditingId(f.rowId)
    setForm({
      form: f.form,
      label: f.label,
      field_type: f.field_type,
      required: f.required,
      optionsText: (Array.isArray(f.options) ? f.options : []).join('\n'),
    })
    setErr('')
  }

  function cancel() { setEditingId(null); setForm(BLANK); setErr('') }

  async function save(e) {
    e.preventDefault()
    setErr('')
    if (!form.label.trim()) return setErr('Label is required.')

    const options = needsOptions
      ? form.optionsText.split('\n').map((s) => s.trim()).filter(Boolean)
      : []
    if (needsOptions && options.length === 0) return setErr('Add at least one option.')

    setBusy(true)
    try {
      if (editingId) {
        const { error } = await supabase.from('form_fields')
          .update({ label: form.label.trim(), field_type: form.field_type, required: form.required, options })
          .eq('id', editingId)
        if (error) throw error
      } else {
        const nextOrder = Math.max(0, ...fields.filter((f) => f.form === form.form).map((f) => f.sort_order)) + 1
        // the oje_/iv_ prefix is how an answer is matched back to its form
        const prefix = { interview: 'iv', oje: 'oje' }[form.form]
        const { error } = await supabase.from('form_fields').insert({
          form: form.form,
          key: prefix ? `${prefix}_${crypto.randomUUID().slice(0, 8)}` : null,
          label: form.label.trim(),
          field_type: form.field_type,
          required: form.required,
          options,
          sort_order: nextOrder,
        })
        if (error) throw error
      }
      cancel()
      await reload()
    } catch (e) {
      setErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    if (!confirm('Delete this field? Applications already filled keep their saved answers.')) return
    await supabase.from('form_fields').delete().eq('id', id)
    await reload()
  }

  async function toggleActive(f) {
    await supabase.from('form_fields').update({ active: !f.active }).eq('id', f.rowId)
    await reload()
  }

  async function moveField(list, idx, dir) {
    const a = list[idx], b = list[idx + dir]
    if (!b) return
    await supabase.from('form_fields').update({ sort_order: b.sort_order }).eq('id', a.rowId)
    await supabase.from('form_fields').update({ sort_order: a.sort_order }).eq('id', b.rowId)
    await reload()
  }

  return (
    <section className="ledger p-6">
      <h2 className="font-display text-lg font-700">Form fields</h2>
      <p className="text-sm text-gray-500 mb-5">
        Changes apply to new submissions. Applications already filled keep their saved answers.
        The score is worked out automatically from the rating fields.
      </p>

      {loading
        ? <div className="flex items-center gap-2 text-sm text-gray-500 mb-4"><Spinner /> Loading…</div>
        : Object.entries(FORMS).map(([formKey, title]) => {
          const list = fields.filter((f) => f.form === formKey)
          return (
            <div key={formKey} className="mb-6">
              <div className="font-mono text-[11px] uppercase tracking-widest text-gray-400 mb-2">{title}</div>
              <ol className="space-y-2">
                {list.length === 0 && <li className="text-sm text-gray-500">No fields yet.</li>}
                {list.map((f, idx) => (
              <li
                key={f.rowId}
                className={`flex items-center gap-3 px-3 py-2.5 border
                  ${f.active
                    ? 'bg-white border-line'
                    : 'bg-soft border-dashed border-line opacity-70'}`}
              >
                <GripVertical size={15} className="text-gray-300 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium truncate">
                    {f.label}{f.required && <span className="text-clay"> *</span>}
                  </div>
                  <div className="font-mono text-[11px] uppercase tracking-wide text-gray-400">
                    {FIELD_TYPES[f.field_type]?.label || f.field_type}
                    {!f.active && ' · hidden'}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button title="Move up" onClick={() => moveField(list, idx, -1)} className="p-1.5 hover:bg-soft">
                    <ArrowUp size={14} />
                  </button>
                  <button title="Move down" onClick={() => moveField(list, idx, 1)} className="p-1.5 hover:bg-soft">
                    <ArrowDown size={14} />
                  </button>
                  <button
                    title={f.active ? 'Hide' : 'Show'}
                    onClick={() => toggleActive(f)}
                    className="p-1.5 hover:bg-soft text-xs font-mono"
                  >
                    {f.active ? 'HIDE' : 'SHOW'}
                  </button>
                  <button title="Edit" onClick={() => startEdit(f)} className="p-1.5 hover:bg-soft">
                    <Pencil size={14} />
                  </button>
                  <button title="Delete" onClick={() => remove(f.rowId)} className="p-1.5 hover:bg-clay/10 text-clay">
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
                ))}
              </ol>
            </div>
          )
        })}

      {/* ── Add / Edit form ── */}
      <form onSubmit={save} className="border-t border-line pt-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-700">{editingId ? 'Edit field' : 'Add a field'}</h3>
          {editingId && (
            <button type="button" onClick={cancel} className="text-sm text-gray-500 flex items-center gap-1">
              <X size={14} /> Cancel edit
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Form" required>
            <select className={inputCls} value={form.form} onChange={upd('form')} disabled={!!editingId}>
              {Object.entries(FORMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Question label" required>
            <input
              className={inputCls}
              value={form.label}
              onChange={upd('label')}
              placeholder="e.g. Expected salary"
            />
          </Field>
          <Field label="Field type" required>
            <select className={inputCls} value={form.field_type} onChange={upd('field_type')}>
              {Object.entries(FIELD_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </Field>
        </div>

        {needsOptions && (
          <Field label="Options (one per line)" required>
            <textarea
              className={inputCls}
              rows={3}
              value={form.optionsText}
              onChange={upd('optionsText')}
              placeholder={'Option A\nOption B\nOption C'}
            />
          </Field>
        )}

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.required}
            onChange={(e) => setForm({ ...form, required: e.target.checked })}
          />
          Required field
        </label>

        {err && (
          <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>
        )}

        <Button type="submit" disabled={busy}>
          {busy ? <Spinner /> : (editingId ? 'Save changes' : <><Plus size={15} /> Add field</>)}
        </Button>
      </form>
    </section>
  )
}

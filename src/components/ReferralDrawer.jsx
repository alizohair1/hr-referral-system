import Journey from './Journey'
import { useEffect, useState, Component } from 'react'
import { supabase } from '../lib/supabase'
import { getCvObjectUrl } from '../lib/cv'
import { useAuth } from '../context/AuthContext'
import {
  STAGES, PIPELINE,
  OJE_FIELDS, INTERVIEW_FIELDS,
  OJE_RATING_IDS, OJE_SCORE_FORMULA,
  IV_RATING_IDS, IV_SCORE_FORMULA,
} from '../lib/constants'
import { StageBadge, Button, Spinner } from './ui'
import { X, FileText, Clock, ChevronDown, ChevronUp, Pencil } from 'lucide-react'

function sv(v) {
  if (v == null) return '—'
  if (typeof v === 'object' && !Array.isArray(v) && 'value' in v) return sv(v.value)
  if (Array.isArray(v)) return v.map(sv).join(', ')
  return String(v)
}

function Row({ label, value }) {
  if (!value && value !== 0) return null
  return (
    <div className="flex justify-between gap-4 py-2 border-b border-line">
      <span className="font-mono text-xs uppercase tracking-wide text-gray-500 shrink-0">{label}</span>
      <span className="text-sm text-right">{value}</span>
    </div>
  )
}

function RatingDisplay({ value }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n}
          className={`w-7 h-7 flex items-center justify-center text-xs font-mono font-600 rounded border
            ${value >= n ? 'bg-accent text-white border-accent' : 'bg-white text-gray-300 border-line'}`}>
          {n}
        </span>
      ))}
    </div>
  )
}

function RatingInput({ value, onChange }) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)}
          className={`w-9 h-9 rounded border text-sm font-mono font-600 transition
            ${value >= n ? 'bg-accent text-white border-accent' : 'bg-white text-gray-400 border-line hover:border-accent hover:text-accent'}`}>
          {n}
        </button>
      ))}
      {value > 0 && <button type="button" onClick={() => onChange(0)} className="ml-2 text-xs text-gray-400 hover:text-clay underline">clear</button>}
    </div>
  )
}

function AutoScoreDisplay({ value }) {
  const filled = value != null && value !== ''
  return (
    <div className={`flex items-center gap-3 px-3 py-2 rounded border ${filled ? 'bg-moss/10 border-moss/30' : 'bg-soft border-line'}`}>
      <span className={`font-display text-xl font-700 ${filled ? 'text-moss' : 'text-gray-300'}`}>{filled ? value : '—'}</span>
      <span className="text-xs text-gray-500">auto-calculated</span>
    </div>
  )
}

function HRInterviewForm({ referralId, existingFeedback, onSaved }) {
  const inputCls = 'w-full px-3 py-2 text-sm border border-line bg-white focus:outline-none focus:border-accent'
  const [open, setOpen]       = useState(!!existingFeedback)
  const [answers, setAnswers] = useState(() => {
    if (!existingFeedback || typeof existingFeedback !== 'object') return {}
    const flat = {}
    for (const [k, v] of Object.entries(existingFeedback)) {
      flat[k] = (v && typeof v === 'object' && 'value' in v) ? v.value : v
    }
    return flat
  })
  const [busy, setBusy]   = useState(false)
  const [err, setErr]     = useState('')
  const [saved, setSaved] = useState(false)
  const setAns = (id) => (val) => setAnswers((a) => ({ ...a, [id]: val }))

  useEffect(() => {
    const vals = IV_RATING_IDS.map((id) => Number(answers[id]) || 0)
    const allFilled = vals.every((v) => v > 0)
    if (allFilled) setAnswers((a) => ({ ...a, iv_total_marks: IV_SCORE_FORMULA(vals.reduce((a, b) => a + b, 0)) }))
    else setAnswers((a) => ({ ...a, iv_total_marks: '' }))
  }, [answers.iv_grooming, answers.iv_interpersonal, answers.iv_integrity, answers.iv_growth_mindset, answers.iv_customer])

  async function save(e) {
    e.preventDefault(); setErr('')
    for (const f of INTERVIEW_FIELDS) {
      if (!f.required || f.type === 'auto_score') continue
      const v = answers[f.id]
      if (v == null || v === '' || v === 0) { setErr(`Please fill: ${f.label}`); return }
    }
    setBusy(true)
    try {
      const snapshot = {}
      for (const f of INTERVIEW_FIELDS) {
        const v = answers[f.id]
        if (v !== undefined && v !== '' && v !== 0) snapshot[f.id] = { label: f.label, type: f.type, value: v }
      }
      const { data: current } = await supabase.from('referrals').select('answers').eq('id', referralId).single()
      const merged = { ...(current?.answers || {}), hr_interview: snapshot }
      const { error } = await supabase.from('referrals').update({ answers: merged }).eq('id', referralId)
      if (error) throw error
      setSaved(true); onSaved?.()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <section>
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between font-mono text-xs uppercase tracking-widest text-gray-500 mb-2 hover:text-accent transition">
        <span>HR Interview Form</span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {!open && existingFeedback && Object.keys(existingFeedback).length > 0 && (
        <div className="text-xs text-gray-400 font-mono mb-1">Feedback recorded · click to expand</div>
      )}
      {open && (
        <form onSubmit={save} className="ledger-tight p-4 space-y-4">
          {saved && <div className="text-sm text-moss bg-moss/10 border border-moss/30 px-3 py-2">Interview feedback saved.</div>}
          {INTERVIEW_FIELDS.map((f) => {
            if (f.type === 'auto_score') return (
              <div key={f.id}>
                <div className="font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{f.label}</div>
                <AutoScoreDisplay value={answers[f.id]} />
              </div>
            )
            return (
              <div key={f.id}>
                <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">
                  {f.label}{f.required && <span className="text-clay"> *</span>}
                </label>
                {f.type === 'rating' && <RatingInput value={answers[f.id] ?? 0} onChange={setAns(f.id)} />}
                {f.type === 'dropdown' && (
                  <select className={inputCls} value={answers[f.id] ?? ''} onChange={(e) => setAns(f.id)(e.target.value)}>
                    <option value="">Select…</option>
                    {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                )}
                {f.type === 'long_text' && <textarea className={inputCls} rows={3} value={answers[f.id] ?? ''} onChange={(e) => setAns(f.id)(e.target.value)} />}
                {f.type === 'short_text' && <input type="text" className={inputCls} value={answers[f.id] ?? ''} onChange={(e) => setAns(f.id)(e.target.value)} />}
              </div>
            )
          })}
          {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}
          <Button type="submit" disabled={busy}>{busy ? <Spinner /> : 'Save interview feedback'}</Button>
        </form>
      )}
    </section>
  )
}

function HRInterviewView({ feedback }) {
  const [open, setOpen] = useState(false)
  if (!feedback || Object.keys(feedback).length === 0) return null
  return (
    <section>
      <button type="button" onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between font-mono text-xs uppercase tracking-widest text-gray-500 mb-2 hover:text-accent transition">
        <span>HR Interview Form</span>
        {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {open && (
        <div className="ledger-tight p-4 space-y-2">
          {Object.values(feedback).map((a, i) =>
            a?.type === 'rating' || a?.type === 'auto_score' ? (
              <div key={i} className="py-2 border-b border-line">
                <div className="font-mono text-xs uppercase tracking-wide text-gray-500 mb-1">{a.label}</div>
                {a.type === 'rating' ? <RatingDisplay value={Number(sv(a.value))} /> : <div className="font-display text-lg font-700 text-moss">{sv(a.value)}</div>}
              </div>
            ) : <Row key={i} label={a.label} value={sv(a.value)} />
          )}
        </div>
      )}
    </section>
  )
}

function BLAnswersView({ answers, ojeOnly = false }) {
  const entries = Object.entries(answers)
    .filter(([k]) => { if (k === 'hr_interview') return false; if (ojeOnly) return k.startsWith('oje_'); return true })
    .map(([, v]) => v)
    .filter((a) => { if (!a || typeof a !== 'object') return false; if (!a.label || !a.type) return false; if (a.value == null || a.value === '') return false; if (Array.isArray(a.value) && a.value.length === 0) return false; return true })

  function safeValue(v) { return sv(v) }

  if (entries.length === 0) return <div className="text-sm text-gray-500">No details provided.</div>

  return entries.map((a, i) =>
    a.type === 'rating' ? (
      <div key={i} className="py-2 border-b border-line">
        <div className="font-mono text-xs uppercase tracking-wide text-gray-500 mb-1">{a.label}</div>
        <RatingDisplay value={Number(safeValue(a.value))} />
      </div>
    ) : a.type === 'auto_score' ? (
      <div key={i} className="py-2 border-b border-line">
        <div className="font-mono text-xs uppercase tracking-wide text-gray-500 mb-1">{a.label}</div>
        <div className="font-display text-lg font-700 text-moss">{safeValue(a.value)}</div>
      </div>
    ) : <Row key={i} label={a.label} value={safeValue(a.value)} />
  )
}

function EditForm({ referral, onSaved, onCancel }) {
  const inputCls = 'w-full px-3 py-2 text-sm border border-line bg-white focus:outline-none focus:border-accent'
  const allFields = [...INTERVIEW_FIELDS, ...OJE_FIELDS]
  const rawAnswers = referral.answers && typeof referral.answers === 'object' ? referral.answers : {}
  const [candidateName, setCandidateName] = useState(referral.candidate_name || '')
  const [answers, setAnswers] = useState(() => {
    const flat = {}
    for (const f of allFields) {
      const stored = rawAnswers[f.id]
      if (stored && typeof stored === 'object' && 'value' in stored) flat[f.id] = stored.value
      else if (stored !== undefined) flat[f.id] = stored
    }
    return flat
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr]   = useState('')
  const setAns = (id) => (val) => setAnswers((a) => ({ ...a, [id]: val }))

  useEffect(() => {
    const vals = IV_RATING_IDS.map((id) => Number(answers[id]) || 0)
    const allFilled = vals.every((v) => v > 0)
    if (allFilled) setAnswers((a) => ({ ...a, iv_total_marks: IV_SCORE_FORMULA(vals.reduce((a, b) => a + b, 0)) }))
    else setAnswers((a) => ({ ...a, iv_total_marks: '' }))
  }, [answers.iv_grooming, answers.iv_interpersonal, answers.iv_integrity, answers.iv_growth_mindset, answers.iv_customer])

  useEffect(() => {
    const vals = OJE_RATING_IDS.map((id) => Number(answers[id]) || 0)
    const allFilled = vals.every((v) => v > 0)
    if (allFilled) setAnswers((a) => ({ ...a, oje_overall: OJE_SCORE_FORMULA(vals.reduce((a, b) => a + b, 0)) }))
    else setAnswers((a) => ({ ...a, oje_overall: '' }))
  }, [answers.oje_grasp, answers.oje_energy, answers.oje_hygiene, answers.oje_listening, answers.oje_patience, answers.oje_teamwork, answers.oje_willingness])

  async function save(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const updatedAnswers = { ...rawAnswers }
      for (const f of allFields) {
        const v = answers[f.id]
        if (v !== undefined && v !== '' && v !== 0) updatedAnswers[f.id] = { label: f.label, type: f.type, value: v }
        else delete updatedAnswers[f.id]
      }
      const { error } = await supabase.from('referrals').update({ candidate_name: candidateName.trim(), answers: updatedAnswers }).eq('id', referral.id)
      if (error) throw error
      onSaved()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  async function markNotRecommended() {
    if (!confirm('Mark this application as Not Recommended? This will move it to Rejected.')) return
    setBusy(true); setErr('')
    try {
      const { error } = await supabase.rpc('move_stage', { p_referral_id: referral.id, p_to_stage: 'rejected', p_reason: 'Not recommended' })
      if (error) throw error
      await supabase.from('referrals').update({ bl_oje_pending: false }).eq('id', referral.id)
      onSaved()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save} className="space-y-5 pb-6">
      <div className="flex items-center justify-between pt-2">
        <h3 className="font-display font-700 text-sm">Editing application</h3>
        <button type="button" onClick={onCancel} className="text-xs text-gray-500 hover:text-clay flex items-center gap-1"><X size={13} /> Cancel</button>
      </div>
      <div>
        <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">Candidate Name <span className="text-clay">*</span></label>
        <input className={inputCls} value={candidateName} onChange={(e) => setCandidateName(e.target.value)} required />
      </div>
      <div className="border-t border-line pt-4">
        <div className="font-mono text-[10px] uppercase tracking-widest text-gray-400 mb-3">Interview Form</div>
        <div className="space-y-4">{INTERVIEW_FIELDS.map((f) => <EditField key={f.id} field={f} value={answers[f.id]} onChange={setAns(f.id)} inputCls={inputCls} />)}</div>
      </div>
      <div className="border-t border-line pt-4">
        <div className="font-mono text-[10px] uppercase tracking-widest text-gray-400 mb-3">OJE Form</div>
        <div className="space-y-4">{OJE_FIELDS.map((f) => <EditField key={f.id} field={f} value={answers[f.id]} onChange={setAns(f.id)} inputCls={inputCls} />)}</div>
      </div>
      {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}
      <div className="flex flex-wrap gap-3 pt-2">
        <Button type="submit" disabled={busy}>{busy ? <Spinner /> : 'Save changes'}</Button>
        <Button type="button" variant="reject" disabled={busy} onClick={markNotRecommended}>{busy ? <Spinner /> : 'Not Recommended'}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function EditField({ field, value, onChange, inputCls }) {
  if (field.type === 'auto_score') return (
    <div>
      <div className="font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</div>
      <div className="px-3 py-2 bg-soft border border-line text-sm text-moss font-700">{value || '—'} <span className="text-xs text-gray-400 font-400">auto-calculated</span></div>
    </div>
  )
  if (field.type === 'rating') return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <div className="flex items-center gap-1">
        {[1,2,3,4,5].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)}
            className={`w-8 h-8 rounded border text-xs font-mono font-600 transition ${value >= n ? 'bg-accent text-white border-accent' : 'bg-white text-gray-400 border-line hover:border-accent'}`}>{n}</button>
        ))}
        {value > 0 && <button type="button" onClick={() => onChange(0)} className="ml-1 text-xs text-gray-400 hover:text-clay underline">clear</button>}
      </div>
    </div>
  )
  if (field.type === 'dropdown') return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <select className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        <option value="">Select…</option>
        {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  )
  if (field.type === 'date') return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <input type="date" className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
  if (field.type === 'long_text') return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <textarea className={inputCls} rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
  if (field.type === 'number') return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <input type="number" className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
  return (
    <div>
      <label className="block font-mono text-[10px] uppercase tracking-wide text-gray-500 mb-1">{field.label}</label>
      <input type="text" className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function ReferralDrawer({ referral, onClose, canAct }) {
  const { profile }           = useAuth()
  const [cv, setCv]           = useState(null)
  const [events, setEvents]   = useState([])
  const [busy, setBusy]       = useState(false)
  const [reason, setReason]   = useState('')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (!referral) return
    let url = null
    getCvObjectUrl(referral.cv_path, referral.cv_mime).then((u) => { url = u; setCv(u) })
    supabase.from('referral_events').select('*, actor:actor_id(full_name)')
      .eq('referral_id', referral.id).order('created_at')
      .then(({ data }) => setEvents(data ?? []))
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [referral])

  if (!referral) return null

  const rawAnswers        = referral.answers && typeof referral.answers === 'object' ? referral.answers : {}
  const hrFeedback        = rawAnswers.hr_interview || null
  const isHRInitiated     = referral.initiated_by === 'hr'
  const isClaimed         = referral.stage !== 'inbox'
  const isFinal           = ['accepted', 'rejected'].includes(referral.stage)
  const showHRForm        = isClaimed && !['inbox'].includes(referral.stage)
  const nextStages        = PIPELINE.filter((s) => s !== referral.stage)
  const canEdit           = !isFinal && ['hr', 'admin'].includes(profile?.role)
  const isNoShow          = referral.decision_reason === 'No Show'

  const hrInitiatedAnswers = isHRInitiated
    ? Object.entries(rawAnswers).filter(([k]) => k.startsWith('iv_')).map(([, v]) => v)
        .filter((a) => a && a.value != null && a.value !== '')
    : []

  async function claim() {
    setBusy(true)
    const { error } = await supabase.rpc('claim_referral', { p_referral_id: referral.id })
    setBusy(false)
    if (error) alert(error.message)
    else onClose()
  }

  async function move(to) {
    setBusy(true)
    const { error } = await supabase.rpc('move_stage', { p_referral_id: referral.id, p_to_stage: to, p_reason: reason || null })
    if (!error && ['accepted', 'rejected'].includes(to) && referral.bl_oje_pending) {
      await supabase.from('referrals').update({ bl_oje_pending: false }).eq('id', referral.id)
    }
    setBusy(false)
    if (error) alert(error.message)
    else onClose()
  }

  return (
    <div className="fixed inset-0 z-50 !m-0 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={onClose} />
      <div className="relative w-full max-w-md bg-paper h-full sm:rounded-l-3xl drawer overflow-auto shadow-2xl">

        {/* Header */}
        <div className="sticky top-0 z-10 bg-ink text-paper px-6 py-4 flex items-center justify-between">
          <div>
            <div className="font-display text-lg font-700">{referral.candidate_name}</div>
            <div className="text-white/60 text-sm">{referral.position || '—'}</div>
          </div>
          <div className="flex items-center gap-2">
            {canEdit && !editing && (
              <button onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 text-xs text-white/70 hover:text-white border border-white/20 hover:border-white/50 px-2.5 py-1.5 transition">
                <Pencil size={13} /> Edit
              </button>
            )}
            <button onClick={onClose} className="text-white/70 hover:text-white"><X size={20} /></button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          {editing ? (
            <EditForm referral={referral} onSaved={() => { setEditing(false); onClose() }} onCancel={() => setEditing(false)} />
          ) : (<>

          <Journey stage={referral.stage} atBranch={referral.bl_oje_pending} />

          {/* Stage + No Show badge + date */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <StageBadge stage={referral.stage} />
              {isNoShow && (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-clay/10 text-clay border border-clay/20">
                  No Show
                </span>
              )}
            </div>
            <span className="font-mono text-xs text-gray-500">
              {new Date(referral.created_at).toLocaleDateString()}
            </span>
          </div>

          <section>
            <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2">
              {isHRInitiated ? 'OJE Details (submitted by BL)' : 'BL Submission'}
            </h3>
            <div className="ledger-tight p-4">
              <BLAnswersView answers={rawAnswers} ojeOnly={isHRInitiated} />
            </div>
          </section>

          {isHRInitiated && hrInitiatedAnswers.length > 0 && (
            <section>
              <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2">HR Interview Form</h3>
              <div className="ledger-tight p-4 space-y-2">
                {hrInitiatedAnswers.map((a, i) =>
                  a.type === 'rating' ? (
                    <div key={i} className="py-2 border-b border-line">
                      <div className="font-mono text-xs uppercase tracking-wide text-gray-500 mb-1">{a.label}</div>
                      <RatingDisplay value={Number(sv(a.value))} />
                    </div>
                  ) : a.type === 'auto_score' ? (
                    <div key={i} className="py-2 border-b border-line">
                      <div className="font-mono text-xs uppercase tracking-wide text-gray-500 mb-1">{a.label}</div>
                      <div className="font-display text-lg font-700 text-moss">{sv(a.value)}</div>
                    </div>
                  ) : <Row key={i} label={a.label} value={sv(a.value)} />
                )}
              </div>
            </section>
          )}

          <section>
            <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2">Referral</h3>
            <div className="ledger-tight p-4">
              <Row label="Referred by" value={referral.referrer?.full_name} />
              <Row label="Branch"      value={referral.branch || referral.referrer?.branch} />
              <Row label="Claimed by"  value={referral.claimer?.full_name || '—'} />
            </div>
          </section>

          <section>
            <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2">CV</h3>
            {referral.cv_path
              ? cv
                ? <a href={cv} target="_blank" rel="noreferrer" download={referral.cv_name || 'cv'}
                    className="ledger-tight p-4 flex items-center gap-3 hover:border-accent transition">
                    <FileText size={18} className="text-accent" />
                    <span className="text-sm">{referral.cv_name || 'Open candidate CV'}</span>
                  </a>
                : <div className="ledger-tight p-4 flex items-center gap-2 text-sm text-gray-500"><Spinner /> Loading…</div>
              : <div className="text-sm text-gray-500">No CV attached.</div>
            }
          </section>

          {canAct && showHRForm && !isFinal && (
            <HRInterviewForm referralId={referral.id} existingFeedback={hrFeedback} onSaved={() => {}} />
          )}

          {(!canAct || isFinal) && hrFeedback && (
            <HRInterviewView feedback={hrFeedback} />
          )}

          {events.length > 0 && (
            <section>
              <h3 className="font-mono text-xs uppercase tracking-widest text-gray-500 mb-2 flex items-center gap-1.5">
                <Clock size={13} /> Timeline
              </h3>
              <ol className="space-y-2 stagger">
                {events.map((e) => (
                  <li key={e.id} className="flex items-start gap-3 text-sm">
                    <span className="w-2 h-2 rounded-full mt-1.5 shrink-0" style={{ background: STAGES[e.to_stage]?.color }} />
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

          {canAct && (
            <section className="space-y-3 pt-2">
              {referral.stage === 'inbox' ? (
                <Button onClick={claim} disabled={busy} className="w-full">{busy ? <Spinner /> : 'Claim this application'}</Button>
              ) : !isFinal ? (
                <>
                  <textarea value={reason} onChange={(e) => setReason(e.target.value)}
                    placeholder="Reason / note (optional)"
                    className="w-full px-3 py-2 text-sm border border-line bg-white focus:outline-none focus:border-accent" rows={2} />
                  <div className="flex flex-wrap gap-2">
                    {nextStages.filter((s) => STAGES[s]).map((s) => (
                      <Button key={s} disabled={busy}
                        variant={s === 'accepted' ? 'accept' : s === 'rejected' ? 'reject' : 'ghost'}
                        onClick={() => move(s)} className="flex-1 min-w-[120px]">
                        {STAGES[s]?.label || s}
                      </Button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="text-sm text-gray-500 text-center py-2">Final decision recorded.</div>
              )}
            </section>
          )}

          </>)}
        </div>
      </div>
    </div>
  )
}

class DrawerErrorBoundary extends Component {
  constructor(props) { super(props); this.state = { error: null } }
  static getDerivedStateFromError(e) { return { error: e } }
  render() {
    if (this.state.error) return (
      <div className="fixed inset-0 z-50 !m-0 flex justify-end">
        <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={this.props.onClose} />
        <div className="relative w-full max-w-md bg-paper h-full sm:rounded-l-3xl drawer flex flex-col items-center justify-center gap-4 shadow-2xl p-8">
          <div className="text-clay text-sm font-medium">Failed to load application details.</div>
          <div className="text-xs text-gray-400 font-mono">{String(this.state.error?.message || '')}</div>
          <button onClick={this.props.onClose} className="px-4 py-2 bg-ink text-paper text-sm">Close</button>
        </div>
      </div>
    )
    return this.props.children
  }
}

export default function ReferralDrawerWithBoundary(props) {
  return (
    <DrawerErrorBoundary onClose={props.onClose}>
      <ReferralDrawer {...props} />
    </DrawerErrorBoundary>
  )
}

import Stepper from '../../components/Stepper'
import { Celebrate } from '../../components/Mascot'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { SCORE_ID, scoreOf } from '../../lib/constants'
import { Button, Field, inputCls, Spinner } from '../../components/ui'
import { DynamicField, isEmpty } from '../../components/DynamicField'
import { useFormFields } from '../../hooks/useFormFields'
import {
  uploadCv, validateCv, ACCEPTED_CV, MAX_CV_MB,
} from '../../lib/cv'
import { UploadCloud, X } from 'lucide-react'

// ─── File upload field ────────────────────────────────────────────────────────
function FileUploadField({ label, accept, file, onFile, onClear, hint }) {
  return (
    <Field label={label}>
      {file ? (
        <div className="flex items-center gap-3 px-4 py-3 border border-line bg-white">
          <UploadCloud size={18} className="text-accent shrink-0" />
          <span className="text-sm flex-1 truncate">{file.name}</span>
          <button type="button" onClick={onClear} className="text-gray-400 hover:text-clay">
            <X size={16} />
          </button>
        </div>
      ) : (
        <label className="flex items-center gap-3 px-4 py-6 border border-dashed border-line bg-white cursor-pointer hover:border-accent transition">
          <UploadCloud size={20} className="text-accent" />
          <span className="text-sm text-gray-600">{hint}</span>
          <input type="file" accept={accept} className="hidden"
            onChange={(e) => { onFile(e.target.files?.[0] ?? null); e.target.value = '' }} />
        </label>
      )}
    </Field>
  )
}

function SectionHeader({ title, subtitle }) {
  return (
    <div className="border-t border-line pt-5 pb-1">
      <div className="font-mono text-[11px] uppercase tracking-widest text-gray-400">{title}</div>
      {subtitle && <p className="text-xs text-gray-400 mt-0.5">{subtitle}</p>}
    </div>
  )
}

const STEP_NAMES = ['Interview', 'OJE', 'CV & send']

export default function ReferForm() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const [name, setName]       = useState('')
  const [answers, setAnswers] = useState({})
  const [cv, setCv]           = useState(null)
  const [busy, setBusy]       = useState(false)
  const [err, setErr]         = useState('')
  const [done, setDone]       = useState(false)
  const [step, setStep]       = useState(0)
  const { interview, oje, extra: customFields, loading: fieldsLoading } = useFormFields({ activeOnly: true })
  const values = { ...answers, [SCORE_ID.interview]: scoreOf(interview, answers), [SCORE_ID.oje]: scoreOf(oje, answers) }

  const setAns = (id) => (val) => setAnswers((a) => ({ ...a, [id]: val }))

  function handleCv(file) {
    if (!file) return
    const e = validateCv(file)
    if (e) { setErr(e); return }
    setErr(''); setCv(file)
  }

  const go = (n) => { setErr(''); setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  // check this step's required fields before moving on
  function next(form) {
    if (!form.reportValidity()) return
    const missing = [interview, oje][step].find((f) => f.required && isEmpty(values[f.id]))
    if (missing) return setErr(`Please fill: ${missing.label}`)
    go(step + 1)
  }

  async function submit(e) {
    e.preventDefault()
    if (step < 2) return next(e.target)
    setErr(''); setBusy(true)
    try {
      const allFields = [...interview, ...oje, ...customFields]
      const missing = allFields.find((f) => f.required && isEmpty(values[f.id]))
      if (missing) throw new Error(`Please fill: ${missing.label}`)
      if (!name.trim()) throw new Error('Candidate name is required.')

      let cv_path = null, cv_name = null, cv_mime = null
      if (cv) {
        const m = await uploadCv(cv, profile.id)
        cv_path = m.path; cv_name = m.originalName; cv_mime = m.mime
      }

      const answerSnapshot = {}
      for (const f of allFields) {
        const v = values[f.id]
        if (!isEmpty(v)) answerSnapshot[f.id] = { label: f.label, type: f.type, value: v }
      }

      const { error } = await supabase.from('referrals').insert({
        candidate_name: name, candidate_email: answers['oje_email'] || null,
        position: answers['oje_designation'] || answers['iv_position'] || null,
        answers: answerSnapshot, cv_path, cv_name, cv_mime,
        referred_by: profile.id,
        branch: answers['oje_branch'] || answers['iv_recommended_branch'] || profile.branch,
      })
      if (error) throw error
      setDone(true)
      setTimeout(() => nav('/bl/referrals'), 1200)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (done) return <Celebrate title="Referral sent to HR" text="Redirecting to your referrals…" />

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <header className="mb-6">
        <div className="font-mono text-xs uppercase tracking-widest text-gray-500">New referral</div>
        <h1 className="font-display text-3xl font-700 mt-1">Refer a Candidate</h1>
        <p className="text-sm text-gray-500 mt-1">Fill both forms, upload the CV, then send to HR.</p>
      </header>

      <Stepper steps={STEP_NAMES} current={step} />

      <form onSubmit={submit} key={step} className="ledger p-5 sm:p-7 space-y-5 rise">
        {step === 0 && <>
        <Field label="Candidate name" required>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>

        <SectionHeader title="Interview Form" />
        <div className="space-y-5">
          {interview.map((f) => <DynamicField key={f.id} field={f} value={values[f.id]} onChange={setAns(f.id)} />)}
        </div>

        </>}

        {step === 1 && <>
        <SectionHeader title="OJE Form" subtitle="On-the-job evaluation details" />
        <div className="space-y-5">
          {oje.map((f) => <DynamicField key={f.id} field={f} value={values[f.id]} onChange={setAns(f.id)} />)}
        </div>

        </>}

        {step === 2 && <>
        {customFields.length > 0 && (
          <>
            <SectionHeader title="Additional questions" />
            <div className="space-y-5">
              {customFields.map((f) => <DynamicField key={f.id} field={f} value={answers[f.id]} onChange={setAns(f.id)} />)}
            </div>
          </>
        )}

        <SectionHeader title="CV / Resume" />
        <FileUploadField
          label="Upload CV"
          accept={ACCEPTED_CV}
          file={cv}
          onFile={handleCv}
          onClear={() => setCv(null)}
          hint={`PDF, DOC, DOCX, JPG or PNG — max ${MAX_CV_MB} MB`}
        />

        </>}

        {err && <div role="alert" className="text-sm text-clay bg-clay/10 border border-clay/30 rounded-xl px-3 py-2 pop">{err}</div>}

        <div className="flex gap-3 pt-2">
          {step > 0 && <Button type="button" variant="ghost" onClick={() => go(step - 1)}>Back</Button>}
          <Button type="submit" disabled={busy || fieldsLoading}>
            {busy ? <Spinner /> : step < 2 ? 'Next' : 'Send to HR'}
          </Button>
          <Button type="button" variant="ghost" className="ml-auto" onClick={() => nav('/bl')}>Cancel</Button>
        </div>
      </form>
    </div>
  )
}

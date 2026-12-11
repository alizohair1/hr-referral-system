import Stepper from '../../components/Stepper'
import { Celebrate, Pot } from '../../components/Mascot'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { BRANCHES, SCORE_ID, scoreOf } from '../../lib/constants'
import { DynamicField, isEmpty } from '../../components/DynamicField'
import { useFormFields } from '../../hooks/useFormFields'
import { Button, Field, inputCls, Spinner } from '../../components/ui'
import { uploadCv, validateCv, ACCEPTED_CV, MAX_CV_MB } from '../../lib/cv'
import { UploadCloud, X } from 'lucide-react'

function FileUploadField({ label, accept, file, onFile, onClear, hint }) {
  return (
    <Field label={label}>
      {file ? (
        <div className="flex items-center gap-3 px-4 py-3 border border-line bg-white">
          <UploadCloud size={18} className="text-accent shrink-0" />
          <span className="text-sm flex-1 truncate">{file.name}</span>
          <button type="button" onClick={onClear} className="text-gray-400 hover:text-clay"><X size={16} /></button>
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

export default function HRCreateApplication() {
  const { profile } = useAuth()
  const nav = useNavigate()
  const isOL = profile?.role === 'ol'
  const branchOptions = isOL ? profile.branches ?? [] : BRANCHES
  const home = isOL ? '/ol' : '/hr/board'
  const { interview, loading: fieldsLoading } = useFormFields({ activeOnly: true })
  const [candidateName, setCandidateName] = useState('')
  const [branch, setBranch]               = useState('')
  const [answers, setAnswers]             = useState({})
  const [cv, setCv]                       = useState(null)
  const [busy, setBusy]                   = useState(false)
  const [err, setErr]                     = useState('')
  const [done, setDone]                   = useState(false)
  const [step, setStep]                   = useState(0)
  const [doneType, setDoneType]           = useState('') // 'sent' | 'not_recommended'

  const setAns = (id) => (val) => setAnswers((a) => ({ ...a, [id]: val }))
  const values = { ...answers, [SCORE_ID.interview]: scoreOf(interview, answers) }
  const missingField = () => interview.find((f) => f.required && f.type !== 'auto_score' && isEmpty(values[f.id]))

  function handleCv(file) {
    if (!file) return
    const e = validateCv(file)
    if (e) { setErr(e); return }
    setErr(''); setCv(file)
  }

  const go = (n) => { setErr(''); setStep(n); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  async function submit(e) {
    e.preventDefault(); setErr('')
    if (step === 0) return go(1)
    if (!candidateName.trim()) return setErr('Candidate name is required.')
    if (!branch) { setStep(0); return setErr('Please select a branch.') }
    const missing = missingField()
    if (missing) return setErr(`Please fill: ${missing.label}`)
    setBusy(true)
    try {
      let cv_path = null, cv_name = null, cv_mime = null
      if (cv) { const m = await uploadCv(cv, profile.id); cv_path = m.path; cv_name = m.originalName; cv_mime = m.mime }

      const answerSnapshot = {}
      for (const f of interview) {
        const v = values[f.id]
        if (!isEmpty(v)) answerSnapshot[f.id] = { label: f.label, type: f.type, value: v }
      }

      const { error } = await supabase.from('referrals').insert({
        candidate_name: candidateName.trim(),
        position: answers['iv_position'] || null,
        answers: answerSnapshot, cv_path, cv_name, cv_mime,
        referred_by: profile.id, branch, assigned_branch: branch,
        stage: 'inbox', initiated_by: 'hr', bl_oje_pending: true,
      })
      if (error) throw error
      setDoneType('sent')
      setDone(true)
      setTimeout(() => nav(home), 1500)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  async function notRecommended() {
    setErr('')
    if (!candidateName.trim()) return setErr('Candidate name is required.')
    // branch not required for not recommended
    const missing = missingField()
    if (missing) return setErr(`Please fill: ${missing.label}`)
    setBusy(true)
    try {
      let cv_path = null, cv_name = null, cv_mime = null
      if (cv) { const m = await uploadCv(cv, profile.id); cv_path = m.path; cv_name = m.originalName; cv_mime = m.mime }

      const answerSnapshot = {}
      for (const f of interview) {
        const v = values[f.id]
        if (!isEmpty(v)) answerSnapshot[f.id] = { label: f.label, type: f.type, value: v }
      }

      const { error } = await supabase.from('referrals').insert({
        candidate_name:  candidateName.trim(),
        position:        answers['iv_position'] || null,
        answers:         answerSnapshot,
        cv_path, cv_name, cv_mime,
        referred_by:     profile.id,
        branch:          branch || null,
        assigned_branch: branch || null,
        stage:           'rejected',      // goes straight to rejected
        initiated_by:    'hr',
        bl_oje_pending:  false,           // never goes to BL
      })
      if (error) throw error
      setDoneType('not_recommended')
      setDone(true)
      setTimeout(() => nav('/hr/applications'), 1500)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (done) return doneType === 'not_recommended'
    ? (
      <div className="grid place-items-center py-24 text-center pop">
        <Pot size={160} mood="sleepy" />
        <h2 className="font-display text-3xl font-800 mt-4">Marked as Not Recommended</h2>
        <p className="text-gray-500 mt-1">Application saved and moved to rejected. Redirecting…</p>
      </div>
    )
    : <Celebrate title="Application sent to branch" text="The BL will fill the OJE form and send it back." />

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <header className="mb-6">
        <div className="font-mono text-xs uppercase tracking-widest text-gray-500">{isOL ? 'Operations' : 'HR panel'}</div>
        <h1 className="font-display text-3xl font-700 mt-1">Create Application</h1>
        <p className="text-sm text-gray-500 mt-1">Fill the interview form and assign to a branch BL for OJE.</p>
      </header>

      <Stepper steps={['Candidate', 'Interview']} current={step} />

      <form onSubmit={submit} key={step} className="ledger p-5 sm:p-7 space-y-5 rise">
        {step === 0 && <>
        <Field label="Candidate name" required>
          <input className={inputCls} value={candidateName} onChange={(e) => setCandidateName(e.target.value)} required />
        </Field>
        <Field label="Assign to branch (required for Send to BL)">
          <select className={inputCls} value={branch} onChange={(e) => setBranch(e.target.value)}>
            <option value="">Select branch…</option>
            {branchOptions.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </Field>
        {isOL && branchOptions.length === 0 && (
          <p className="text-sm text-clay">No branches are assigned to you yet. Ask your admin.</p>
        )}

        <div className="border-t border-line pt-5">
          <div className="font-mono text-[11px] uppercase tracking-widest text-gray-400 mb-4">Upload CV</div>
          <FileUploadField label="Upload CV" accept={ACCEPTED_CV} file={cv}
            onFile={(f) => { if (!f) return; const e = validateCv(f); if (e) { setErr(e); return; } setErr(''); setCv(f) }}
            onClear={() => setCv(null)} hint={`PDF, DOC, DOCX, JPG or PNG — max ${MAX_CV_MB} MB`} />
        </div>
        </>}

        {step === 1 && <>
        <div className="border-t border-line pt-5">
          <div className="font-mono text-[11px] uppercase tracking-widest text-gray-400 mb-4">Interview Form</div>
          <div className="space-y-5">
            {interview.map((f) => <DynamicField key={f.id} field={f} value={values[f.id]} onChange={setAns(f.id)} />)}
          </div>
        </div>
        </>}

        {err && <div role="alert" className="text-sm text-clay bg-clay/10 border border-clay/30 rounded-xl px-3 py-2 pop">{err}</div>}
        <div className="flex flex-wrap gap-3 pt-2">
          {step > 0 && <Button type="button" variant="ghost" onClick={() => go(0)}>Back</Button>}
          <Button type="submit" disabled={busy || fieldsLoading}>
            {busy ? <Spinner /> : step === 0 ? 'Next' : 'Send to branch BL'}
          </Button>
          {step === 1 && !isOL && (
            <Button type="button" variant="reject" disabled={busy || fieldsLoading} onClick={notRecommended}>
              {busy ? <Spinner /> : 'Not Recommended'}
            </Button>
          )}
          <Button type="button" variant="ghost" className="ml-auto" onClick={() => nav(home)}>Cancel</Button>
        </div>
      </form>
    </div>
  )
}

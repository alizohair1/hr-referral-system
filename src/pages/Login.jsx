import { Pot } from '../components/Mascot'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Button, Field, inputCls, Spinner } from '../components/ui'

export default function Login() {
  const { session, loading } = useAuth()
  const nav = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  if (!loading && session) { nav('/'); return null }

  const upd = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: form.email, password: form.password,
      })
      if (error) throw error
      nav('/')
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex relative overflow-hidden flex-col justify-between bg-ink text-paper p-12 m-3 rounded-[2rem]">
        {Array.from({ length: 22 }, (_, i) => (
          <span key={i} aria-hidden="true" className="absolute w-1.5 h-1.5 rounded-full bg-[#ff8a1f] shadow-[0_0_12px_3px_#ff6f03]"
            style={{ left: `${(i * 41) % 97}%`, top: `${(i * 29) % 93}%`, animation: `drift ${4 + (i % 5)}s ${i * 0.3}s ease-in-out infinite` }} />
        ))}
        <div className="font-display text-xl font-800">Referral Desk</div>
        <div className="relative stagger">
          <h1 className="font-display text-6xl leading-[1.02] font-800">
            Know someone<br/>great?<br/><span className="text-glow">Add them to the pot.</span>
          </h1>
          <p className="mt-6 text-white/60 max-w-sm">
            Every referral tracked from the branch to the final decision.
          </p>
          <Pot size={230} className="mt-8" />
        </div>
        <div className="font-mono text-xs text-white/40">BL · OL · HR · ADMIN</div>
      </div>

      <div className="grid place-items-center p-6">
        <form onSubmit={submit} className="ledger w-full max-w-sm p-7 space-y-4 rise">
          <div className="flex justify-center lg:hidden"><Pot size={130} /></div>
          <img src="/logo.png" alt="" className="h-12 w-auto"
            onError={(e) => { e.currentTarget.style.display = 'none' }} />
          <div>
            <h2 className="font-display text-3xl font-800">Welcome back</h2>
            <p className="text-sm text-gray-500 mt-1">Use the credentials your admin gave you.</p>
          </div>

          <Field label="Email" required>
            <input type="email" className={inputCls} value={form.email} onChange={upd('email')} required />
          </Field>
          <Field label="Password" required>
            <input type="password" className={inputCls} value={form.password} onChange={upd('password')} required />
          </Field>

          {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}

          <Button type="submit" disabled={busy} className="w-full">
            {busy ? <Spinner /> : 'Sign in'}
          </Button>

          <p className="text-xs text-gray-400 text-center">
            No account? Ask your administrator to create one for you.
          </p>
        </form>
      </div>
    </div>
  )
}

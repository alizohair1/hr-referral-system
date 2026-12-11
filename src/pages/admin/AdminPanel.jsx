import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useReferrals } from '../../hooks/useReferrals'
import { useAuth } from '../../context/AuthContext'
import { Stat, Spinner, Button, Field, inputCls, PageHeader } from '../../components/ui'
import FormBuilder from '../../components/FormBuilder'
import { UserPlus, CheckCircle2, Pencil, Trash2, X, KeyRound } from 'lucide-react'
import { STAGES, BRANCHES } from '../../lib/constants'

const EMPTY = { full_name: '', email: '', password: '', role: 'bl', branch: '', branches: [] }

function BranchPicker({ value, onChange }) {
  return (
    <fieldset>
      <legend className="font-mono text-xs uppercase tracking-wide text-gray-600">Branches</legend>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {BRANCHES.map(b => (
          <label key={b} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={value.includes(b)}
              onChange={() => onChange(value.includes(b) ? value.filter(x => x !== b) : [...value, b])} />
            {b}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function ConfirmDialog({ message, onConfirm, onCancel }) {
  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={onCancel} />
      <div className="relative bg-white rounded-3xl p-6 max-w-sm w-full mx-4 max-h-[90vh] overflow-auto shadow-xl pop space-y-4">
        <p className="text-sm">{message}</p>
        <div className="flex gap-3">
          <Button variant="reject" onClick={onConfirm}>Delete</Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </div>
    </div>
  )
}

// ─── Reset password modal ─────────────────────────────────────────────────────
// Uses the admin-create-user edge function infrastructure to reset passwords
function ResetPasswordModal({ user, onClose }) {
  const [password, setPassword]       = useState('')
  const [forceChange, setForceChange] = useState(true)
  const [busy, setBusy]               = useState(false)
  const [err, setErr]                 = useState('')
  const [ok, setOk]                   = useState('')

  async function submit(e) {
    e.preventDefault(); setErr(''); setOk(''); setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('admin-reset-password', {
        body: { user_id: user.id, new_password: password, force_change: forceChange },
      })
      if (error || data?.error) throw new Error(data?.error || error.message)
      setOk(`Password reset for ${user.email}.` + (forceChange ? ' They must set a new one on next login.' : ''))
      setPassword('')
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  return (
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={onClose} />
      <div className="relative bg-white rounded-3xl p-6 max-w-sm w-full mx-4 max-h-[90vh] overflow-auto shadow-xl pop space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-700">Reset password</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>
        <p className="text-sm text-gray-500">
          Setting a new password for <span className="font-medium text-ink">{user.full_name}</span> ({user.email}).
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Field label="New password" required>
            <input className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)}
              required minLength={6} placeholder="min 6 characters" autoComplete="new-password" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <input type="checkbox" checked={forceChange} onChange={(e) => setForceChange(e.target.checked)} />
            Require them to change it again on next login
          </label>
          {err && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{err}</div>}
          {ok  && <div className="text-sm text-moss bg-moss/10 border border-moss/30 px-3 py-2 flex items-center gap-2"><CheckCircle2 size={15}/>{ok}</div>}
          <div className="flex gap-3">
            <Button type="submit" disabled={busy}>{busy ? <Spinner /> : 'Reset password'}</Button>
            <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function AdminPanel() {
  const { rows, loading, reload: reloadReferrals } = useReferrals()
  const { createUser } = useAuth()
  const [users, setUsers]       = useState([])
  const [savingId, setSavingId] = useState(null)
  const [nu, setNu]             = useState(EMPTY)
  const [creating, setCreating] = useState(false)
  const [createErr, setCreateErr] = useState('')
  const [createOk, setCreateOk]   = useState('')
  const [editUser, setEditUser]   = useState(null)
  const [editForm, setEditForm]   = useState({})
  const [editBusy, setEditBusy]   = useState(false)
  const [editErr, setEditErr]     = useState('')
  const [resetUser, setResetUser] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleteErr, setDeleteErr] = useState('')

  async function loadUsers() {
    const { data } = await supabase.from('profiles').select('*').order('created_at')
    setUsers(data ?? [])
  }
  useEffect(() => { loadUsers() }, [])

  const updNu = (k) => (e) => setNu({ ...nu, [k]: e.target.value })

  async function submitNewUser(e) {
    e.preventDefault(); setCreateErr(''); setCreateOk(''); setCreating(true)
    try {
      await createUser(nu)
      setCreateOk(`Account created for ${nu.email}. They must change the password on first login.`)
      setNu(EMPTY); await loadUsers()
    } catch (e) { setCreateErr(e.message) } finally { setCreating(false) }
  }

  async function setRole(id, role) {
    setSavingId(id)
    await supabase.from('profiles').update({ role }).eq('id', id)
    await loadUsers(); setSavingId(null)
  }

  function startEdit(u) {
    setEditUser(u)
    setEditForm({ full_name: u.full_name, branch: u.branch || '', role: u.role, branches: u.branches || [] })
    setEditErr('')
  }

  async function saveEdit(e) {
    e.preventDefault(); setEditErr(''); setEditBusy(true)
    try {
      const { error } = await supabase.from('profiles')
        .update({ full_name: editForm.full_name, branch: editForm.branch, role: editForm.role, branches: editForm.branches })
        .eq('id', editUser.id)
      if (error) throw error
      setEditUser(null); await loadUsers()
    } catch (e) { setEditErr(e.message) } finally { setEditBusy(false) }
  }

  async function deleteUser(id) {
    setDeleteErr(''); setConfirmDelete(null)
    const { error } = await supabase.functions.invoke('admin-delete-user', { body: { user_id: id } })
    if (error) {
      const body = await error.context?.json?.().catch(() => null)
      return setDeleteErr(body?.error || error.message)
    }
    await loadUsers()
  }

  async function deleteApplication(id) {
    setDeleteErr(''); setConfirmDelete(null)
    // RLS blocks a delete silently, so ask for the deleted rows back
    const { data, error } = await supabase.from('referrals').delete().eq('id', id).select('id')
    if (error || !data.length) return setDeleteErr(error?.message || 'Not deleted: the database did not allow it.')
    await reloadReferrals()
  }

  if (loading) return <div className="grid place-items-center py-20"><Spinner /></div>

  const counts = {
    total:    rows.length,
    bls:      users.filter(u => u.role === 'bl').length,
    hr:       users.filter(u => u.role === 'hr').length,
    accepted: rows.filter(r => r.stage === 'accepted').length,
  }

  return (
    <div className="space-y-8">
      <PageHeader kicker="Administration" title="Admin panel" />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 stagger">
        <Stat label="Total referrals" value={counts.total} />
        <Stat label="Branch leaders"  value={counts.bls} />
        <Stat label="HR staff"        value={counts.hr}       accent="#3b5bff" />
        <Stat label="Hired"           value={counts.accepted} accent="#1f7a5a" />
      </div>

      <section className="ledger p-6">
        <div className="flex items-center gap-2 mb-1">
          <UserPlus size={18} className="text-accent" />
          <h2 className="font-display text-lg font-700">Create user</h2>
        </div>
        <p className="text-sm text-gray-500 mb-4">Set a temporary password. The user must change it on first login.</p>
        <form onSubmit={submitNewUser} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Full name" required><input className={inputCls} value={nu.full_name} onChange={updNu('full_name')} required /></Field>
            <Field label="Email" required><input type="email" className={inputCls} value={nu.email} onChange={updNu('email')} required /></Field>
            <Field label="Temporary password" required>
              <input className={inputCls} value={nu.password} onChange={updNu('password')} required minLength={6} placeholder="min 6 characters" />
            </Field>
            <Field label="Role" required>
              <select className={inputCls} value={nu.role} onChange={updNu('role')}>
                <option value="bl">Branch Leader</option>
                <option value="hr">HR</option>
                <option value="ol">OL</option>
                <option value="admin">Admin</option>
              </select>
            </Field>
            {nu.role === 'ol'
              ? <BranchPicker value={nu.branches} onChange={branches => setNu({ ...nu, branches })} />
              : (
                <Field label="Branch">
                  <select className={inputCls} value={nu.branch} onChange={updNu('branch')}>
                    <option value="">Select branch…</option>
                    {BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
                  </select>
                </Field>
              )}
          </div>
          {createErr && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{createErr}</div>}
          {createOk  && <div className="text-sm text-moss bg-moss/10 border border-moss/30 px-3 py-2 flex items-center gap-2"><CheckCircle2 size={15}/>{createOk}</div>}
          <Button type="submit" disabled={creating}>{creating ? <Spinner /> : 'Create user'}</Button>
        </form>
      </section>

      <FormBuilder />

      {deleteErr && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{deleteErr}</div>}

      <section className="ledger overflow-hidden">
        <div className="p-6 pb-3">
          <h2 className="font-display text-lg font-700">Users & roles</h2>
          <p className="text-sm text-gray-500">Edit, change roles, reset passwords, or delete users.</p>
        </div>
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="bg-soft text-left font-mono text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th className="px-6 py-3">Name</th>
              <th className="px-4 py-3 hidden sm:table-cell">Email</th>
              <th className="px-4 py-3 hidden md:table-cell">Branch</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map(u => (
              <tr key={u.id} className="border-t border-line">
                <td className="px-6 py-3 font-medium">{u.full_name}</td>
                <td className="px-4 py-3 hidden sm:table-cell text-gray-600">{u.email}</td>
                <td className="px-4 py-3 hidden md:table-cell text-gray-600">{(u.role === 'ol' ? u.branches?.join(', ') : u.branch) || '—'}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <select value={u.role} onChange={e => setRole(u.id, e.target.value)}
                      className="px-2 py-1.5 border border-line bg-white text-sm">
                      <option value="bl">BL</option>
                      <option value="hr">HR</option>
                      <option value="ol">OL</option>
                      <option value="admin">Admin</option>
                    </select>
                    {savingId === u.id && <Spinner />}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => startEdit(u)} className="p-1.5 hover:bg-soft text-gray-500 hover:text-accent" title="Edit"><Pencil size={14} /></button>
                    <button onClick={() => setResetUser(u)} className="p-1.5 hover:bg-soft text-gray-500 hover:text-accent" title="Reset password"><KeyRound size={14} /></button>
                    <button onClick={() => setConfirmDelete({ type: 'user', id: u.id, label: u.full_name })} className="p-1.5 hover:bg-clay/10 text-clay" title="Delete"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      <section className="ledger overflow-hidden">
        <div className="p-6 pb-3">
          <h2 className="font-display text-lg font-700">All applications</h2>
          <p className="text-sm text-gray-500">View and delete any application.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-soft text-left font-mono text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-5 py-3">Candidate</th>
                <th className="px-4 py-3 hidden sm:table-cell">Position</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3 hidden md:table-cell">Date</th>
                <th className="px-4 py-3">Delete</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-5 py-3 font-medium">{r.candidate_name}</td>
                  <td className="px-4 py-3 hidden sm:table-cell text-gray-600">{r.position || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs px-2 py-0.5 rounded"
                        style={{ background: (STAGES[r.bl_oje_pending ? 'sent_to_bl' : r.stage]?.color ?? '#999') + '22',
                                 color: STAGES[r.bl_oje_pending ? 'sent_to_bl' : r.stage]?.color ?? '#999' }}>
                        {r.bl_oje_pending ? 'Sent to BL' : (STAGES[r.stage]?.label || r.stage)}
                      </span>
                      {r.decision_reason === 'No Show' && (
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-clay/10 text-clay border border-clay/20">No Show</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell text-gray-500 font-mono text-xs">{new Date(r.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => setConfirmDelete({ type: 'application', id: r.id, label: r.candidate_name })}
                      className="p-1.5 hover:bg-clay/10 text-clay" title="Delete application"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="px-5 py-8 text-center text-gray-500">No applications yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {editUser && (
        <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center">
          <div className="absolute inset-0 bg-ink/40 backdrop-blur-sm fade" onClick={() => setEditUser(null)} />
          <div className="relative bg-white rounded-3xl p-6 max-w-sm w-full mx-4 max-h-[90vh] overflow-auto shadow-xl pop space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-700">Edit user</h3>
              <button onClick={() => setEditUser(null)} className="text-gray-400 hover:text-gray-600"><X size={18} /></button>
            </div>
            <form onSubmit={saveEdit} className="space-y-4">
              <Field label="Full name" required>
                <input className={inputCls} value={editForm.full_name} onChange={e => setEditForm({ ...editForm, full_name: e.target.value })} required />
              </Field>
              {editForm.role === 'ol'
                ? <BranchPicker value={editForm.branches} onChange={branches => setEditForm({ ...editForm, branches })} />
                : (
                  <Field label="Branch">
                    <select className={inputCls} value={editForm.branch} onChange={e => setEditForm({ ...editForm, branch: e.target.value })}>
                      <option value="">No branch</option>
                      {BRANCHES.map(b => <option key={b} value={b}>{b}</option>)}
                    </select>
                  </Field>
                )}
              <Field label="Role">
                <select className={inputCls} value={editForm.role} onChange={e => setEditForm({ ...editForm, role: e.target.value })}>
                  <option value="bl">Branch Leader</option>
                  <option value="hr">HR</option>
                  <option value="ol">OL</option>
                  <option value="admin">Admin</option>
                </select>
              </Field>
              {editErr && <div className="text-sm text-clay bg-clay/10 border border-clay/30 px-3 py-2">{editErr}</div>}
              <div className="flex gap-3">
                <Button type="submit" disabled={editBusy}>{editBusy ? <Spinner /> : 'Save changes'}</Button>
                <Button type="button" variant="ghost" onClick={() => setEditUser(null)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {resetUser && <ResetPasswordModal user={resetUser} onClose={() => setResetUser(null)} />}

      {confirmDelete && (
        <ConfirmDialog
          message={`Are you sure you want to delete "${confirmDelete.label}"? This cannot be undone.`}
          onConfirm={() => confirmDelete.type === 'user' ? deleteUser(confirmDelete.id) : deleteApplication(confirmDelete.id)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  )
}

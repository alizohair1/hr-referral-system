import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
const AuthContext = createContext(null)
export const useAuth = () => useContext(AuthContext)
export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  async function loadProfile(userId) {
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single()
    setProfile(data ?? null)
  }
  // Keep Supabase Realtime auth in sync with the current session, so
  // WebSocket subscriptions (useReferrals) connect with the user JWT
  // instead of just the anon key. Prevents /realtime/v1/websocket 401 loops.
  // Wrapped in try/catch so any API surface change can never crash the app.
  function syncRealtimeAuth(currentSession) {
    try {
      if (currentSession?.access_token) {
        supabase.realtime.setAuth(currentSession.access_token)
      } else {
        supabase.realtime.setAuth(null)
      }
    } catch (e) {
      console.warn('Realtime setAuth failed:', e)
    }
  }
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session)
      syncRealtimeAuth(data.session)
      if (data.session) await loadProfile(data.session.user.id)
      setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange(async (_e, s) => {
      setSession(s)
      syncRealtimeAuth(s)
      if (s) await loadProfile(s.user.id)
      else setProfile(null)
    })
    return () => sub.subscription.unsubscribe()
  }, [])
  const signOut = () => supabase.auth.signOut()
  // Calls the secure Edge Function to create a user (admin only, enforced server-side)
  async function createUser({ email, password, full_name, role, branch, branches }) {
    const { data, error } = await supabase.functions.invoke('admin-create-user', {
      body: { email, password, full_name, role, branch, branches },
    })
    if (error) {
      let msg = error.message
      try { const ctx = await error.context?.json(); if (ctx?.error) msg = ctx.error } catch {}
      throw new Error(msg)
    }
    if (data?.error) throw new Error(data.error)
    return data
  }
  // Calls the secure Edge Function to reset a user's password (admin only, enforced server-side).
  // forceChange=true (default) makes the user set a new password on their next login,
  // same as a freshly created account.
  async function resetUserPassword(userId, newPassword, forceChange = true) {
    const { data, error } = await supabase.functions.invoke('admin-reset-password', {
      body: { user_id: userId, new_password: newPassword, force_change: forceChange },
    })
    if (error) {
      let msg = error.message
      try { const ctx = await error.context?.json(); if (ctx?.error) msg = ctx.error } catch {}
      throw new Error(msg)
    }
    if (data?.error) throw new Error(data.error)
    return data
  }
  return (
    <AuthContext.Provider value={{ session, profile, loading, signOut, createUser, resetUserPassword, refreshProfile: () => session && loadProfile(session.user.id) }}>
      {children}
    </AuthContext.Provider>
  )
}

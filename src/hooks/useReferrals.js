import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

// Live list of referrals (RLS scopes rows per role). Realtime keeps inboxes in sync.
// The subscription only opens when a user session exists — this prevents the
// /realtime/v1/websocket 401 loop that occurred when the hook mounted without
// an authenticated user.
export function useReferrals() {
  const { session } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('referrals')
      .select('*, referrer:referred_by(full_name,branch), claimer:claimed_by(full_name)')
      .order('created_at', { ascending: false })
    setRows(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    // No session yet (e.g. login page or app still bootstrapping): don't fetch
    // and don't open a Realtime channel. This is what stops the 401 spam.
    if (!session?.user) {
      setRows([])
      setLoading(false)
      return
    }

    load()

    const ch = supabase.channel('referrals-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'referrals' }, load)
      .subscribe()

    return () => {
      supabase.removeChannel(ch)
    }
  }, [session?.user?.id, load])

  return { rows, loading, reload: load }
}

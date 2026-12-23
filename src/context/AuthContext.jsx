import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState('')

  // 1. Sesi. Callback dibuat sinkron (tanpa await Supabase di dalamnya) untuk menghindari deadlock.
  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (!data.session) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) { setProfile(null); setLoading(false) }
    })
    return () => { mounted = false; sub.subscription.unsubscribe() }
  }, [])

  // 2. Profil mengikuti user id
  const userId = session?.user?.id
  const loadProfile = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
    if (error || !data) {
      setAuthError('Profil tidak ditemukan. Hubungi admin.')
      await supabase.auth.signOut()
      setLoading(false)
      return
    }
    if (!data.is_active) {
      setAuthError('Akun dinonaktifkan. Hubungi admin.')
      await supabase.auth.signOut()
      setLoading(false)
      return
    }
    setProfile(data)
    setLoading(false)
  }, [userId])

  useEffect(() => { loadProfile() }, [loadProfile])

  const signIn = useCallback(async (email, password) => {
    setAuthError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      return { error: error.message === 'Invalid login credentials' ? 'Email atau password salah.' : error.message }
    }
    return { error: null }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setProfile(null)
  }, [])

  const value = useMemo(() => ({
    session, profile, loading, authError, signIn, signOut,
    refreshProfile: loadProfile,
    isAdmin: profile?.role === 'admin',
  }), [session, profile, loading, authError, signIn, signOut, loadProfile])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return ctx
}

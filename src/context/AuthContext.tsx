import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { CloudProfile } from '../lib/cloud'
import type { User } from '@supabase/supabase-js'

interface State {
  profile: CloudProfile | null
  refreshProfile: () => void
  user: User | null
  loading: boolean
  passwordRecovery: boolean
  clearPasswordRecovery: () => void
  signOut: () => Promise<void>
}

const C = createContext<State>({
  user: null,
  profile: null,
  refreshProfile: () => undefined,
  loading: true,
  passwordRecovery: false,
  clearPasswordRecovery: () => undefined,
  signOut: async () => undefined
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [passwordRecovery, setPasswordRecovery] = useState(() => new URLSearchParams(window.location.search).get('auth') === 'recovery')

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }
    void supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)
      setLoading(false)
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = user?.id
  const [profile, setProfile] = useState<CloudProfile | null>(null)
  const [revision, setRevision] = useState(0)
  const refreshProfile = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    const client = supabase
    if (!client || !userId) {
      setProfile(null)
      return
    }
    const controller = new AbortController()
    const { signal } = controller
    let nextRefresh = 0
    let pending = false
    const load = async () => {
      if (pending || Date.now() < nextRefresh) return
      pending = true
      try {
        const { data, error } = await client.from('profiles').select('*')
          .eq('id', userId).abortSignal(signal).maybeSingle()
        if (error || signal.aborted) return
        nextRefresh = Date.now() + 120_000
        const next = data as CloudProfile | null
        setProfile(previous => JSON.stringify(previous) === JSON.stringify(next) ? previous : next)
      } catch {
        // Keep the last known profile during a temporary network failure.
      } finally {
        pending = false
      }
    }
    const refreshIfVisible = () => {
      if (!document.hidden) void load()
    }
    void load()
    const timer = window.setInterval(refreshIfVisible, 30_000)
    document.addEventListener('visibilitychange', refreshIfVisible)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfVisible)
    }
  }, [userId, revision])

  const signOut = async () => { await supabase?.auth.signOut() }
  const clearPasswordRecovery = () => {
    setPasswordRecovery(false)
    const url = new URL(window.location.href)
    url.searchParams.delete('auth')
    window.history.replaceState(null, '', url)
  }
  return <C.Provider value={{ user, profile: profile?.id === userId ? profile : null, refreshProfile, loading, passwordRecovery, clearPasswordRecovery, signOut }}>{children}</C.Provider>
}

export const useAuth = () => useContext(C)

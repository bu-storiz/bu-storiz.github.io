import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
let client: SupabaseClient | null = null
if (url && key) {
  try {
    const parsed = new URL(url)
    if (['https:', 'http:'].includes(parsed.protocol) && parsed.hostname) client = createClient(url, key)
  } catch {
    client = null
  }
}
export const configured = client !== null
export const supabase = client

// Without a configured provider /authorize sends the browser to a raw JSON error.
export async function googleEnabled(): Promise<boolean> {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(url.replace(/\/$/, '') + '/auth/v1/settings', {
      headers: { apikey: key },
      cache: 'no-store',
      signal: controller.signal
    })
    if (!response.ok) throw new Error('Auth settings unavailable')
    const settings = await response.json()
    return settings.external?.google === true
  } finally {
    window.clearTimeout(timeout)
  }
}

// Supabase and HashRouter both use the fragment. Let the SDK consume it before
// mounting routes, including after email confirmation and password recovery.
export async function finishAuthRedirect() {
  if (!supabase) return
  const current = new URL(window.location.href)
  const hash = new URLSearchParams(current.hash.slice(1))
  const params = [hash, current.searchParams].find(values =>
    ['access_token', 'error', 'error_description', 'error_code'].some(name => values.has(name))
  )
  if (!params) return

  const { error } = await supabase.auth.initialize()
  const target = new URL(current.pathname, current.origin)
  if (error || !params.has('access_token')) {
    const issue = params.get('error_code') === 'otp_expired' ? 'expired'
      : params.get('error') === 'access_denied' ? 'cancelled' : 'callback'
    target.hash = '/login?issue=' + issue
  } else {
    const next = current.searchParams.get('next')
    if (next && /^\/share\/[0-9a-f-]{36}$/i.test(next)) target.searchParams.set('next', next)
    if (params.get('type') === 'recovery' || current.searchParams.get('auth') === 'recovery') {
      target.searchParams.set('auth', 'recovery')
    }
    target.hash = '/'
  }
  window.history.replaceState(null, '', target)
}

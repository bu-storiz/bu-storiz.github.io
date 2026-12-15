import { useEffect, useSyncExternalStore } from 'react'
import { readSetting, writeSetting } from './settings'
import { supabase } from './supabase'

export interface Announcement {
  body: string
  active: boolean
  updated_at: string
}

interface Config { force_reload_at: string | null }

let announcement: Announcement | null = null
let refreshingAnnouncement = false
let refreshingConfig = false
const listeners = new Set<() => void>()

const notify = (): void => listeners.forEach(listener => listener())

async function refreshAnnouncement(): Promise<void> {
  if (!supabase || refreshingAnnouncement) return
  refreshingAnnouncement = true
  try {
    const { data, error } = await supabase.from('announcements').select('body,active,updated_at').eq('id', 1).maybeSingle()
    if (error) return
    const next = data as Announcement | null
    if (JSON.stringify(next) !== JSON.stringify(announcement)) {
      announcement = next
      notify()
    }
  } catch {
    // Keep the most recently loaded announcement when the connection is temporarily unavailable.
  } finally {
    refreshingAnnouncement = false
  }
}

async function refreshConfig(): Promise<void> {
  if (!supabase || refreshingConfig) return
  refreshingConfig = true
  try {
    const { data, error } = await supabase.from('app_config').select('force_reload_at').eq('id', 1).maybeSingle()
    if (error) return
    const stamp = (data as Config | null)?.force_reload_at
    if (!stamp) return
    const previous = readSetting<string>('force-reload', '')
    if (previous && previous !== stamp) {
      writeSetting('force-reload', stamp)
      window.location.reload()
      return
    }
    writeSetting('force-reload', stamp)
  } catch {
    // A temporary config request failure should not interrupt navigation.
  } finally {
    refreshingConfig = false
  }
}

// Keep the last check across route changes, but never poll a hidden tab.
function visiblePoll(refresh: () => Promise<void>, interval: number) {
  let due = 0
  return () => {
    let timer: number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      if (document.hidden) return
      const now = Date.now()
      if (now >= due) {
        due = now + interval
        void refresh()
      }
      timer = window.setTimeout(schedule, due - now)
    }
    document.addEventListener('visibilitychange', schedule)
    schedule()
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }
}

const pollAnnouncements = visiblePoll(refreshAnnouncement, 30_000)
const pollConfig = visiblePoll(refreshConfig, 300_000)

export function useReloadCheck(enabled: boolean) {
  useEffect(() => {
    if (enabled && supabase) return pollConfig()
  }, [enabled])
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const stop = pollAnnouncements()
  return () => {
    listeners.delete(listener)
    stop()
  }
}

const getSnapshot = () => announcement

export function useAppConfig() {
  return { announcement: useSyncExternalStore(subscribe, getSnapshot, getSnapshot) }
}

import { useSyncExternalStore } from 'react'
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
let announcementTimer: number | undefined
let configTimer: number | undefined
let listeners = new Set<() => void>()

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

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1 && supabase) {
    void refreshAnnouncement()
    void refreshConfig()
    announcementTimer = window.setInterval(() => void refreshAnnouncement(), 30_000)
    configTimer = window.setInterval(() => void refreshConfig(), 300_000)
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      if (announcementTimer !== undefined) window.clearInterval(announcementTimer)
      if (configTimer !== undefined) window.clearInterval(configTimer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    void refreshAnnouncement()
    void refreshConfig()
  }
}

const getSnapshot = (): Announcement | null => announcement

export function useAppConfig(): { announcement: Announcement | null } {
  return { announcement: useSyncExternalStore(subscribe, getSnapshot, getSnapshot) }
}

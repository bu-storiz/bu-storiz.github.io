import { useEffect, useState, useSyncExternalStore } from 'react'
import { readSetting, writeSetting } from './settings'
import { supabase } from './supabase'

export interface Announcement {
  body: string
  active: boolean
  updated_at: string
  duration_minutes: number
}

interface Config { force_reload_at: string | null }

let announcement: Announcement | null = null
let refreshingAnnouncement = false
let refreshingConfig = false
const listeners = new Set<() => void>()

const notify = (): void => listeners.forEach(listener => listener())

export const announcementFields = 'body,active,updated_at,duration_minutes'

function setAnnouncement(next: Announcement | null) {
  if (JSON.stringify(next) === JSON.stringify(announcement)) return
  announcement = next
  notify()
}

export async function publishAnnouncement(body: string, minutes: number) {
  if (!supabase) throw new Error('Supabase unavailable')
  const { data, error } = await supabase.rpc('publish_announcement', {
    p_body: body.trim(), p_duration_minutes: minutes
  })
  if (error) throw error
  setAnnouncement(data as Announcement)
}

async function refreshAnnouncement(): Promise<void> {
  if (!supabase || refreshingAnnouncement) return
  refreshingAnnouncement = true
  try {
    const previous = announcement
    const { data, error } = await supabase.from('announcements').select(announcementFields).eq('id', 1).maybeSingle()
    // A publication may have finished while this older read was in flight.
    if (!error && previous === announcement) setAnnouncement(data as Announcement | null)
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
  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  const [, updateClock] = useState(0)
  const expiresAt = current?.active
    ? Date.parse(current.updated_at) + current.duration_minutes * 60_000 : 0

  const visible = expiresAt > Date.now()

  useEffect(() => {
    if (!visible) return
    let timer: number | undefined
    const schedule = () => {
      window.clearTimeout(timer)
      const remaining = expiresAt - Date.now()
      if (remaining <= 0) updateClock(Date.now())
      else timer = window.setTimeout(schedule, Math.min(remaining, 2_147_483_647))
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [expiresAt, visible])

  return { announcement: visible ? current : null }
}

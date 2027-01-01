import { useEffect, useRef, useState } from 'react'

let listeners: Array<() => void> = []
let revision = 0
export const dataRevision = () => revision

export const notifyChange = (): void => {
  revision++
  listeners.slice().forEach(listener => listener())
}

export function useLiveQuery<T>(loader: () => Promise<T>, deps: readonly unknown[] = []): T | undefined {
  const [value, setValue] = useState<T>()
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    let active = true
    let inFlight = false
    let queued = false
    let retryTimer: number | undefined

    const load = async (): Promise<void> => {
      if (!active) return
      if (inFlight) {
        queued = true
        return
      }
      inFlight = true
      try {
        const result = await loaderRef.current()
        if (active) setValue(result)
      } catch {
        if (active && retryTimer === undefined) {
          retryTimer = window.setTimeout(() => {
            retryTimer = undefined
            void load()
          }, 5000)
        }
      } finally {
        inFlight = false
        if (active && queued) {
          queued = false
          void load()
        }
      }
    }

    const refresh = (): void => {
      if (retryTimer !== undefined) {
        window.clearTimeout(retryTimer)
        retryTimer = undefined
      }
      void load()
    }

    refresh()
    listeners.push(refresh)
    const onVisibilityChange = (): void => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      if (retryTimer !== undefined) window.clearTimeout(retryTimer)
      listeners = listeners.filter(listener => listener !== refresh)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, deps)

  return value
}

import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../lib/cloud'
import { useI18n } from '../lib/useI18n'

const imageUrl = import.meta.env.VITE_SPONSOR_IMAGE?.trim() ?? ''
const targetUrl = import.meta.env.VITE_SPONSOR_URL?.trim() ?? ''
const frequency = Math.max(0, Number(import.meta.env.VITE_SPONSOR_INTERSTITIAL_EVERY ?? 5) || 0)
const validHttpUrl = (value: string): boolean => {
  try { return ['https:', 'http:'].includes(new URL(value, window.location.origin).protocol) } catch { return false }
}
const excludedPath = (path: string): boolean => path.startsWith('/quiz') || path.startsWith('/study') || path.startsWith('/resume') || path.startsWith('/result') || path.startsWith('/admin') || path === '/login'

export default function TransitionAd() {
  const { pathname } = useLocation()
  const profile = useProfile()
  const { t } = useI18n()
  const previousPath = useRef(pathname)
  const transitionCount = useRef(0)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (previousPath.current !== pathname) {
      const eligible = !excludedPath(previousPath.current) && !excludedPath(pathname)
      previousPath.current = pathname
      if (eligible && profile?.role !== 'admin' && !profile?.ads_disabled && frequency > 0 && imageUrl && targetUrl && validHttpUrl(imageUrl) && validHttpUrl(targetUrl)) {
        transitionCount.current += 1
        if (transitionCount.current % frequency === 0) setOpen(true)
      }
    }
  }, [pathname, profile?.ads_disabled])

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [open])

  if (!open) return null
  return <div className="transition-ad-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
    <section className="transition-ad-card" role="dialog" aria-modal="true" aria-label={t('advertisement')}>
      <header><span className="ad-label">{t('advertisement')}</span><button className="transition-ad-close" type="button" onClick={() => setOpen(false)} aria-label={t('closeSettings')}>×</button></header>
      <a href={targetUrl} target="_blank" rel="sponsored noopener noreferrer"><img src={imageUrl} alt={t('sponsorPartner')} /></a>
    </section>
  </div>
}

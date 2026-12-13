import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../lib/cloud'

const VIGNETTE_SCRIPT_ID = 'san-quiz-monetag-vignette'

const restrictedPath = (path: string): boolean =>
  path.startsWith('/quiz') || path.startsWith('/study') || path.startsWith('/resume') ||
  path.startsWith('/result') || path.startsWith('/admin') || path === '/login'

export default function MonetagAds() {
  const { pathname } = useLocation()
  const profile = useProfile()

  useEffect(() => {
    const restricted = restrictedPath(pathname) || profile?.role === 'admin' || profile?.ads_disabled === true
    if (restricted || !profile || document.getElementById(VIGNETTE_SCRIPT_ID)) return

    // Vignette is a page-level banner and does not need the MultiTag service worker.
    // Keep it as a single script; route changes must never trigger a document reload.
    const vignette = document.createElement('script')
    vignette.id = VIGNETTE_SCRIPT_ID
    vignette.dataset.zone = '12398469'
    vignette.src = 'https://n6wxm.com/vignette.min.js'
    vignette.async = true
    document.head.append(vignette)
  }, [pathname, profile?.ads_disabled, profile?.role])

  return null
}

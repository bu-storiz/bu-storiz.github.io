import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../lib/cloud'

let monetagScriptsAdded = false

const restrictedPath = (path: string): boolean =>
  path.startsWith('/quiz') || path.startsWith('/study') || path.startsWith('/resume') ||
  path.startsWith('/result') || path.startsWith('/admin') || path === '/login'

export default function MonetagAds() {
  const { pathname } = useLocation()
  const profile = useProfile()

  useEffect(() => {
    const restricted = restrictedPath(pathname) || profile?.role === 'admin' || profile?.ads_disabled === true
    if (restricted) {
      // Onclick registers global click handlers. A full document reload clears those
      // handlers when navigating from an ad-enabled route into a protected study flow.
      if (monetagScriptsAdded) window.location.reload()
      return
    }
    if (monetagScriptsAdded) return

    const onclick = document.createElement('script')
    onclick.dataset.zone = '12398468'
    onclick.src = 'https://nap5k.com/tag.min.js'
    onclick.async = true

    const vignette = document.createElement('script')
    vignette.dataset.zone = '12398469'
    vignette.src = 'https://n6wxm.com/vignette.min.js'
    vignette.async = true

    document.head.append(onclick, vignette)
    monetagScriptsAdded = true
  }, [pathname, profile?.ads_disabled, profile?.role])

  return null
}

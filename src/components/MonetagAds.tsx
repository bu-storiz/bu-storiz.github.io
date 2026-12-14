import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../lib/cloud'
import { monetagZones } from '../lib/ads'

const IN_PAGE_PUSH_SCRIPT_ID = 'san-quiz-monetag-in-page-push'
const VIGNETTE_SCRIPT_ID = 'san-quiz-monetag-vignette'

const restrictedPath = (path: string): boolean =>
  path.startsWith('/quiz') || path.startsWith('/study') || path.startsWith('/resume') ||
  path.startsWith('/result') || path.startsWith('/admin') || path === '/login'

export default function MonetagAds() {
  const { pathname } = useLocation()
  const profile = useProfile()

  useEffect(() => {
    const restricted = restrictedPath(pathname) || profile?.role === 'admin' || profile?.ads_disabled === true
    if (restricted || !profile) return

    // These standalone zones need no service worker. Inject them once into the
    // document head, and never tie script loading to route changes or reloads.
    const addZone = (id: string, zone: string, source: string): void => {
      if (!/^\d+$/.test(zone) || document.getElementById(id)) return
      const script = document.createElement('script')
      script.id = id
      script.dataset.zone = zone
      script.src = source
      script.async = true
      document.head.append(script)
    }

    monetagZones.inPagePush.forEach(zone => {
      addZone(`${IN_PAGE_PUSH_SCRIPT_ID}-${zone}`, zone, 'https://nap5k.com/tag.min.js')
    })
    addZone(VIGNETTE_SCRIPT_ID, monetagZones.vignette, 'https://n6wxm.com/vignette.min.js')
  }, [pathname, profile?.ads_disabled, profile?.role])

  return null
}

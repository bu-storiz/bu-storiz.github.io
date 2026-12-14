import { useProfile } from '../lib/cloud'
import { useI18n } from '../lib/useI18n'
import { useLocation } from 'react-router-dom'

type AdPosition = 'bottom' | 'side'

const imageUrl = import.meta.env.VITE_SPONSOR_IMAGE?.trim() ?? ''
const targetUrl = import.meta.env.VITE_SPONSOR_URL?.trim() ?? ''
const altText = import.meta.env.VITE_SPONSOR_ALT?.trim()
const validHttpUrl = (value: string): boolean => {
  try { return ['https:', 'http:'].includes(new URL(value, window.location.origin).protocol) } catch { return false }
}

export default function AdSlot({ position }: { position: AdPosition }) {
  const profile = useProfile()
  const { t } = useI18n()
  const { pathname } = useLocation()
  const excluded = pathname.startsWith('/quiz') || pathname.startsWith('/study') || pathname.startsWith('/resume') || pathname.startsWith('/result') || pathname.startsWith('/admin') || pathname === '/login'
  if (excluded || profile?.role === 'admin' || profile?.ads_disabled || !imageUrl || !targetUrl || !validHttpUrl(imageUrl) || !validHttpUrl(targetUrl)) return null

  return <aside className={`ad-slot ad-${position}`} aria-label={t('advertisement')}>
    <span className="ad-label">{t('advertisement')}</span>
    <a href={targetUrl} target="_blank" rel="sponsored noopener noreferrer" aria-label={altText || t('sponsorPartner')}>
      <img src={imageUrl} alt={altText || t('sponsorPartner')} loading="lazy" />
    </a>
  </aside>
}

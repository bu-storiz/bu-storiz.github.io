import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useProfile } from '../lib/cloud'
import { adsConfigured, detectAdBlock } from '../lib/ads'
import { useI18n } from '../lib/useI18n'

export default function AccessGate({ children }: { children: ReactNode }) {
  const [blocked, setBlocked] = useState(false)
  const [checking, setChecking] = useState(false)
  const location = useLocation()
  const profile = useProfile()
  const { t } = useI18n()
  const exempt = location.pathname.startsWith('/admin') || location.pathname === '/login' || profile?.role === 'admin' || profile?.ads_disabled === true

  const check = useCallback(async () => {
    setChecking(true)
    try { setBlocked(await detectAdBlock()) }
    catch { setBlocked(false) }
    finally { setChecking(false) }
  }, [])

  useEffect(() => {
    if (!adsConfigured || exempt) {
      setBlocked(false)
      return
    }
    void check()
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [check, exempt, location.pathname])

  if (!blocked || exempt) return <>{children}</>
  return <div className="adblock-gate" role="alert">
    <section className="card">
      <span className="adblock-icon" aria-hidden="true">◈</span>
      <h1>{t('adBlockTitle')}</h1>
      <p>{t('adBlockDescription')}</p>
      <button className="btn primary" type="button" disabled={checking} onClick={() => void check()}>{checking ? t('loading') : t('checkAgain')}</button>
    </section>
  </div>
}

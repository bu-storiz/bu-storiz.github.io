import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../lib/useI18n'
import { supabase } from '../lib/supabase'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'

export default function WelcomePage() {
  const { lang, set, t } = useI18n()
  const { loading } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const guest = async () => {
    if (!supabase) {
      setError(t('errorConfig'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const { error: authError } = await supabase.auth.signInAnonymously()
      if (authError) throw authError
    } catch (cause) {
      setError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }

  return <main className="welcome-page">
    <header className="welcome-header">
      <Link className="brand" to="/">✚ San Quiz</Link>
      <div className="welcome-languages" role="group" aria-label={t('language')}>
        {(['ru', 'ro', 'en'] as const).map(language => <button key={language} type="button" className={lang === language ? 'active' : ''} aria-pressed={lang === language} onClick={() => set(language)}>{language.toUpperCase()}</button>)}
      </div>
    </header>
    <section className="welcome-hero">
      <div className="welcome-copy">
        <span className="welcome-eyebrow">{t('welcomeEyebrow')}</span>
        <h1>{t('welcomeTitle')}</h1>
        <p>{t('welcomeDescription')}</p>
        <div className="welcome-actions">
          <Link className="btn primary" to="/login?mode=register">{t('createAccount')}</Link>
          <Link className="btn" to="/login?mode=login">{t('signIn')}</Link>
          <button className="welcome-guest" type="button" disabled={busy || loading} onClick={() => void guest()}>{busy ? t('loading') : t('continueAsGuest')} <span aria-hidden="true">→</span></button>
        </div>
        {error && <p className="alert error" role="alert">{error}</p>}
      </div>
      <div className="welcome-visual" aria-hidden="true">
        <div className="welcome-orb orb-one"/><div className="welcome-orb orb-two"/>
        <div className="welcome-preview-card"><div className="welcome-preview-top"><span>San Quiz</span><span>01 / 20</span></div><strong>{t('welcomePreviewQuestion')}</strong><i/><i/><i className="correct"/><div className="welcome-preview-progress"><span/></div></div>
      </div>
    </section>
    <section className="welcome-features" aria-label={t('welcomeFeatures')}>
      <article><span>✦</span><strong>{t('welcomeFeatureLearn')}</strong><p>{t('welcomeFeatureLearnText')}</p></article>
      <article><span>◷</span><strong>{t('welcomeFeatureProgress')}</strong><p>{t('welcomeFeatureProgressText')}</p></article>
      <article><span>⌕</span><strong>{t('welcomeFeatureReview')}</strong><p>{t('welcomeFeatureReviewText')}</p></article>
    </section>
    <footer className="welcome-footer">San Tech. 2027</footer>
  </main>
}

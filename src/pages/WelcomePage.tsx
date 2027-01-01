import { BrandMark, Icon } from '../components/Icon'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../lib/useI18n'
import { supabase } from '../lib/supabase'
import { friendly } from '../lib/dbErrors'
import { currentLanguage, writeSetting } from '../lib/settings'
import { getTopicSharePreview, isShareToken, type TopicSharePreview } from '../db/topicShares'

export default function WelcomePage() {
  const { lang, set, t } = useI18n()
  const { loading } = useAuth()
  const location = useLocation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [previewIndex, setPreviewIndex] = useState(0)
  const [sharePreview, setSharePreview] = useState<TopicSharePreview | null>(null)
  const [shareError, setShareError] = useState(false)
  const routeToken = location.pathname.match(/^\/share\/([^/]+)$/)?.[1] ?? ''
  const shareToken = isShareToken(routeToken) ? routeToken : ''

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reducedMotion) return
    const timer = window.setInterval(() => setPreviewIndex(index => (index + 1) % 3), 3200)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!shareToken) return
    writeSetting('pending-share-token', shareToken)
    let active = true
    void getTopicSharePreview(shareToken)
      .then(value => { if (active) setSharePreview(value) })
      .catch(() => { if (active) setShareError(true) })
    return () => { active = false }
  }, [shareToken])

  const previewQuestions = [t('welcomePreviewQuestion'), t('welcomePreviewQuestion2'), t('welcomePreviewQuestion3')]
  const previewAnswers = [
    [t('welcomePreviewAnswer1'), t('welcomePreviewAnswer2'), t('welcomePreviewAnswer3')],
    [t('welcomePreviewAnswer4'), t('welcomePreviewAnswer5'), t('welcomePreviewAnswer6')],
    [t('welcomePreviewAnswer7'), t('welcomePreviewAnswer8'), t('welcomePreviewAnswer9')]
  ]
  const correctPreviewAnswer = [0, 1, 0][previewIndex] ?? 0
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
      <Link className="brand" to="/"><BrandMark/>San Quiz</Link>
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
          <Link className="btn primary" to={shareToken ? `/login?mode=register&next=${encodeURIComponent(`/share/${shareToken}`)}` : '/login?mode=register'}>{t('createAccount')}</Link>
          <Link className="btn" to={shareToken ? `/login?mode=login&next=${encodeURIComponent(`/share/${shareToken}`)}` : '/login?mode=login'}>{t('signIn')}</Link>
          <button className="welcome-guest" type="button" disabled={busy || loading} onClick={() => void guest()}>{busy ? t('loading') : t('continueAsGuest')} <span aria-hidden="true">→</span></button>
        </div>
        {error && <p className="alert error" role="alert">{error}</p>}
      </div>
      <div className="welcome-visual" aria-hidden="true">
        <div className="glass-ribbon"/>
        <div className="welcome-preview-card"><div className="welcome-preview-top"><span><BrandMark/>San Quiz</span><span>{String(previewIndex + 1).padStart(2, '0')} / 03</span></div><div className="welcome-preview-content" key={previewIndex}><strong>{previewQuestions[previewIndex]}</strong>{previewAnswers[previewIndex]?.map((answer, index) => <i className={index === correctPreviewAnswer ? 'correct' : ''} key={answer}><span>{index === correctPreviewAnswer ? <Icon name="check" /> : String.fromCharCode(65 + index)}</span>{answer}</i>)}</div><div className="welcome-preview-progress"><span style={{ width: `${(previewIndex + 1) * 100 / previewQuestions.length}%` }}/></div></div>
      </div>
    </section>
    <section className="welcome-features" aria-label={t('welcomeFeatures')}>
      <article><span><Icon name="cards" /></span><strong>{t('welcomeFeatureLearn')}</strong><p>{t('welcomeFeatureLearnText')}</p></article>
      <article><span><Icon name="stats" /></span><strong>{t('welcomeFeatureProgress')}</strong><p>{t('welcomeFeatureProgressText')}</p></article>
      <article><span><Icon name="bookmark" /></span><strong>{t('welcomeFeatureReview')}</strong><p>{t('welcomeFeatureReviewText')}</p></article>
    </section>
    <footer className="welcome-footer">San Tech. 2027</footer>
    {shareToken && createPortal(<div className="share-modal-overlay welcome-share-overlay" role="presentation">
      <section className="share-modal card" role="dialog" aria-modal="true" aria-labelledby="welcome-share-title">
        <span className="share-modal-mark" aria-hidden="true">↗</span>
        <p className="share-eyebrow">{t('shareEyebrow')}</p>
        <h2 id="welcome-share-title">{shareError ? t('shareErrorTitle') : t('shareWelcomeTitle')}</h2>
        {sharePreview ? <><strong className="share-welcome-topic">{sharePreview.name}</strong><p className="muted">{t('shareWelcomeDetails', { chapters: sharePreview.chapterCount, questions: sharePreview.questionCount })}</p></> : <p className="muted">{t('shareWelcomeDescription')}</p>}
        <p>{t('shareWelcomeAccountPrompt')}</p>
        <div className="share-modal-actions welcome-share-actions">
          <Link className="btn primary" to={`/login?mode=register&next=${encodeURIComponent(`/share/${shareToken}`)}`}>{t('createAccount')}</Link>
          <Link className="btn" to={`/login?mode=login&next=${encodeURIComponent(`/share/${shareToken}`)}`}>{t('signIn')}</Link>
          <button className="btn welcome-share-guest" type="button" disabled={busy || loading} onClick={() => void guest()}>{busy ? t('loading') : t('continueAsGuest')}</button>
        </div>
      </section>
    </div>, document.body)}
  </main>
}

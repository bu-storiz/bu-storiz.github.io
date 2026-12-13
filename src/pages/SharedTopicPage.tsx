import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { getTopicSharePreview, importTopicShare, type TopicSharePreview } from '../db/topicShares'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { useI18n } from '../lib/useI18n'

export default function SharedTopicPage() {
  const { token = '' } = useParams()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [preview, setPreview] = useState<TopicSharePreview | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    setActionError('')
    void getTopicSharePreview(token)
      .then(value => { if (active) setPreview(value) })
      .catch(cause => { if (active) setLoadError(friendly(cause, currentLanguage())) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (loading || loadError || !preview) return
    const closeOnEscape = (event: KeyboardEvent): void => { if (event.key === 'Escape' && !busy) navigate('/', { replace: true }) }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [loading, loadError, preview, busy, navigate])

  const accept = async (): Promise<void> => {
    setBusy(true)
    setActionError('')
    try {
      const topicId = await importTopicShare(token)
      navigate(`/topic/${encodeURIComponent(topicId)}`, { replace: true })
    } catch (cause) {
      setActionError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }

  return <main className="share-page">
    {loading && <section className="card share-status-card" role="status">{t('loading')}</section>}
    {loadError && <section className="card share-status-card"><h1>{t('shareErrorTitle')}</h1><p className="muted">{loadError}</p><button className="btn" type="button" onClick={() => navigate('/', { replace: true })}>{t('home')}</button></section>}
    {!loading && !loadError && preview && createPortal(<div className="share-modal-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) navigate('/', { replace: true }) }}>
      <section className="share-modal card" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
        <span className="share-modal-mark" aria-hidden="true">↗</span>
        <p className="share-eyebrow">{t('shareEyebrow')}</p>
        <h1 id="share-modal-title">{t('shareQuestionTitle')}</h1>
        <h2>{preview.name}</h2>
        <p className="muted">{t('shareDetails', { chapters: preview.chapterCount, questions: preview.questionCount })}</p>
        <p>{t('shareImportExplanation')}</p>
        {actionError && <p className="alert error" role="alert">{actionError}</p>}
        <div className="share-modal-actions">
          <button className="btn" type="button" disabled={busy} onClick={() => navigate('/', { replace: true })}>{t('cancel')}</button>
          <button className="btn primary" type="button" disabled={busy} onClick={() => void accept()}>{busy ? t('loading') : t('shareAddButton')}</button>
        </div>
      </section>
    </div>, document.body)}
  </main>
}

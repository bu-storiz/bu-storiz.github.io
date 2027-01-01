import { Icon } from '../components/Icon'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import StudyDashboard from '../components/StudyDashboard'
import { getUnfinishedAttempts, type UnfinishedAttempt } from '../db/progress'
import { getTopics } from '../db/topics'
import { friendly } from '../lib/dbErrors'
import { useAppConfig } from '../lib/appConfig'
import { useI18n } from '../lib/useI18n'
import { currentLanguage, readSetting, writeSetting } from '../lib/settings'
import type { QuizMode, Topic } from '../types/quiz'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { createTopicShare } from '../db/topicShares'
import { useProfile } from '../lib/cloud'

interface ChapterNameRow { id: string; topic_id: string; name: string }

export default function HomePage() {
  const { t, lang } = useI18n()
  const { user } = useAuth()
  const profile = useProfile()
  const { announcement } = useAppConfig()
  const [topics, setTopics] = useState<Topic[]>([])
  const [attempts, setAttempts] = useState<UnfinishedAttempt[]>([])
  const [chapterNames, setChapterNames] = useState<Record<string, string>>({})
  const [showAll, setShowAll] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [hiddenAnnouncement, setHiddenAnnouncement] = useState(() => readSetting<string>('announcement-hidden', ''))
  const [now, setNow] = useState(() => Date.now())
  const [sharingTopicId, setSharingTopicId] = useState('')
  const [shareUrl, setShareUrl] = useState('')
  const [shareStatus, setShareStatus] = useState('')
  const [shareBusy, setShareBusy] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setLoading(true)
    setError('')
    void Promise.all([getTopics(signal), getUnfinishedAttempts(signal)])
      .then(async ([topicRows, attemptRows]) => {
        if (signal.aborted) return
        setTopics(topicRows)
        setAttempts(attemptRows)
        setChapterNames({})
        setLoading(false)
        const chapterIds = [...new Set(attemptRows.flatMap(attempt => attempt.chapter_id ? [attempt.chapter_id] : []))]
        if (supabase && chapterIds.length > 0) {
          const { data, error: chaptersError } = await supabase
            .from('chapters')
            .select('id,topic_id,name')
            .in('id', chapterIds)
            .abortSignal(signal)
          if (signal.aborted || chaptersError) return
          const rows = (data ?? []) as ChapterNameRow[]
          setChapterNames(Object.fromEntries(rows.map(row => [`${row.topic_id}:${row.id}`, row.name])))
        }
      })
      .catch(cause => {
        if (!signal.aborted) setError(friendly(cause, currentLanguage()))
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [refreshKey])

  const visibleTopics = showAll ? topics : topics.slice(0, 5)
  const formatter = useMemo(() => new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }), [lang])
  const elapsed = (startedAt: number): string => {
    const minutes = Math.max(0, Math.floor((Date.now() - startedAt) / 60000))
    if (minutes < 1) return formatter.format(0, 'minute')
    if (minutes < 60) return formatter.format(-minutes, 'minute')
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return formatter.format(-hours, 'hour')
    return formatter.format(-Math.floor(hours / 24), 'day')
  }
  const modeKey = (mode: QuizMode) => ({
    learning: 'modeLearning', exam: 'modeExam', difficult: 'modeDifficult', mistakes: 'modeMistakes'
  } as const)[mode]
  const announcementVisible = Boolean(announcement?.body.trim() && hiddenAnnouncement !== announcement.updated_at)
  const guestExpiry = profile?.created_at ? Date.parse(profile.created_at) + 7 * 24 * 60 * 60 * 1000 : Number.NaN
  const guestTimeLeft = Number.isFinite(guestExpiry)
    ? { days: Math.floor(Math.max(0, guestExpiry - now) / (24 * 60 * 60 * 1000)), hours: Math.floor(Math.max(0, guestExpiry - now) % (24 * 60 * 60 * 1000) / (60 * 60 * 1000)) }
    : null

  const shareTopic = async (topicId: string): Promise<void> => {
    setShareBusy(true)
    setSharingTopicId(topicId)
    setShareStatus('')
    setShareUrl('')
    try {
      const token = await createTopicShare(topicId)
      const url = `${window.location.origin}${window.location.pathname}#/share/${token}`
      setShareUrl(url)
      try {
        await navigator.clipboard.writeText(url)
        setShareStatus(t('shareCopied'))
      } catch {
        setShareStatus(t('shareCopyManual'))
      }
    } catch (cause) {
      setShareStatus(friendly(cause, currentLanguage()))
    } finally {
      setShareBusy(false)
    }
  }

  const copyShareUrl = async (): Promise<void> => {
    if (!shareUrl) return
    try {
      await navigator.clipboard.writeText(shareUrl)
      setShareStatus(t('shareCopied'))
    } catch {
      setShareStatus(t('shareCopyManual'))
    }
  }

  return <>
    <h1>{t('welcome')}</h1>
    {user?.is_anonymous && <section className="card guest-home-notice" aria-labelledby="guest-home-title">
      <div className="guest-home-heading"><span className="guest-home-icon" aria-hidden="true"><Icon name="pulse" /></span><div><p className="guest-home-eyebrow">{t('guestMode')}</p><h2 id="guest-home-title">{t('guestHomeTitle')}</h2></div></div>
      <ul className="guest-home-points">
        <li><span className="guest-point-icon" aria-hidden="true"><Icon name="cards" /></span><span>{t('guestHomeLimit')}</span></li>
        <li><span className="guest-point-icon" aria-hidden="true"><Icon name="display" /></span><span>{t('guestHomeAds')}</span></li>
        <li><span className="guest-point-icon" aria-hidden="true"><Icon name="clock" /></span><span className={guestTimeLeft ? 'guest-expiry-countdown' : undefined}>{guestTimeLeft ? t('guestExpiryCountdown', guestTimeLeft) : t('guestHomeExpiry')}</span></li>
      </ul>
      <p className="guest-home-footnote">{t('guestHomeUpgrade')}</p>
    </section>}
    {announcementVisible && announcement &&
      <section key={announcement.updated_at} className="developer-announcement" aria-label={t('developerAnnouncement')}>
        <div className="developer-announcement-mark" aria-hidden="true"><Icon name="pulse" /></div>
        <div className="developer-announcement-copy"><span>{t('developerAnnouncement')}</span><p>{announcement.body}</p></div>
        <button className="developer-announcement-close" type="button" aria-label={t('hide')} onClick={() => { writeSetting('announcement-hidden', announcement.updated_at); setHiddenAnnouncement(announcement.updated_at) }}>×</button>
      </section>}
    {!announcementVisible && <p className="muted">{t('intro')}</p>}
    {error && <div className="alert error" role="alert"><p>{error}</p><button className="btn" onClick={() => setRefreshKey(value => value + 1)}>{t('reload')}</button></div>}
    {loading ? <EmptyState>{t('loading')}</EmptyState> : <>
      {user && topics.length > 0 && <StudyDashboard key={user.id} owner={user.id} topics={topics} now={now} />}
      <section className="home-topics">
        <div className="home-section-heading"><h2>{t('myTopics')}</h2><span className="pill">{topics.length}</span></div>
        {topics.length === 0 ? <EmptyState>{t('noTopicsDescription')}</EmptyState> :
          <div className="home-topic-grid">{visibleTopics.map(topic => <article className="card row topic-card" key={topic.id}>
            <span className="home-topic-symbol"><Icon name="folder" /></span><div className="home-topic-copy"><h3>{topic.name}</h3><small className="muted">{t('sectionCount', { n: topic.chapter_count })} · {t('questionCount', { n: topic.question_count })}</small></div>
            <div className="home-topic-actions"><button className="btn" type="button" disabled={shareBusy} onClick={() => void shareTopic(topic.id)}><Icon name="share" />{shareBusy && sharingTopicId === topic.id ? t('loading') : t('shareTopic')}</button><Link className="btn primary" to={`/topic/${encodeURIComponent(topic.id)}`}>{t('open')}</Link></div>
            {sharingTopicId === topic.id && shareUrl && <div className="home-share-link"><p role="status">{shareStatus}</p><div><input aria-label={t('shareLink')} readOnly value={shareUrl} onFocus={event => event.currentTarget.select()}/><button className="btn" type="button" onClick={() => void copyShareUrl()}>{t('shareCopyButton')}</button></div></div>}
            {sharingTopicId === topic.id && shareStatus && !shareUrl && <p className="home-share-error" role="alert">{shareStatus}</p>}
          </article>)}</div>}
        {topics.length > 5 && <button className="btn home-expand" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? t('collapseTopics') : t('expandTopics')}<span className={showAll ? 'rotated' : ''} aria-hidden="true">⌄</span></button>}
      </section>
      <section className="home-resume">
        <div className="home-section-heading"><h2>{t('resume')}</h2><span className="pill">{attempts.length}</span></div>
        {attempts.length === 0 ? <div className="card muted">{t('noIncompleteQuizzes')}</div> : attempts.map(attempt => {
          const topic = topics.find(item => item.id === attempt.topic_id)
          const chapter = attempt.chapter_id ? chapterNames[`${attempt.topic_id}:${attempt.chapter_id}`] ?? t('chapters') : t('allTopic')
          return <article className="card resume-card" key={attempt.id}>
            <div className="resume-main"><strong>{topic?.name ?? t('theme')}</strong><span className="pill">{t(modeKey(attempt.mode))}</span></div>
            <div className="resume-details"><span>{chapter}</span><span>{t('questionOf', { current: attempt.current_index + 1, total: attempt.question_ids.length })}</span><span>{elapsed(attempt.started_at)}</span></div>
            <Link className="btn primary" to={`/resume/${attempt.id}`}>{t('continue')}</Link>
          </article>
        })}
      </section>
      <div className="home-add-test"><Link className="btn primary" to="/import"><Icon name="plus" />{t('addTopic')}</Link></div>
    </>}
  </>
}

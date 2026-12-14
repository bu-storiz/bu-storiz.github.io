import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import BookmarkIcon from '../components/BookmarkIcon'
import StudyOutline from '../components/StudyOutline'
import { getTopic, getStudyImage, getStudyImageIds, studyPages, setQuestionDifficult } from '../db/topics'
import { friendly } from '../lib/dbErrors'
import { useI18n } from '../lib/useI18n'
import { currentLanguage } from '../lib/settings'
import { createStudyProgress } from '../lib/studyProgress'
import type { Question, Topic } from '../types/quiz'

function StudyImage({ id, text }: { id: string; text: string }) {
  const { t } = useI18n()
  const [image, setImage] = useState<string | null>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    void getStudyImage(id, signal)
      .then(src => { if (!signal.aborted) setImage(src) })
      .catch(cause => { if (!signal.aborted) setError(friendly(cause, currentLanguage())) })
    return () => controller.abort()
  }, [id])
  if (error) return <p className="alert error" role="alert">{error}</p>
  if (image === undefined) return <p className="muted" role="status">{t('loadingQuestions')}</p>
  return image ? <figure className="study-image"><img src={image} alt={text} decoding="async" /></figure> : null
}

export default function StudyPage() {
  const { topicId } = useParams()
  const { t } = useI18n()
  return topicId ? <StudySession key={topicId} topicId={topicId} /> : <EmptyState>{t('studyNotFound')}</EmptyState>
}

function StudySession({ topicId }: { topicId: string }) {
  const { t } = useI18n()
  const [topic, setTopic] = useState<Topic | null>(null)
  const [questions, setQuestions] = useState<(Question & { searchText: string })[]>([])
  const [total, setTotal] = useState(0)
  const [imageIds, setImageIds] = useState<Set<string>>()
  const [tracker] = useState(() => createStudyProgress(topicId))
  const [studied, setStudied] = useState(0)
  const [index, setIndex] = useState(0)
  const [listOpen, setListOpen] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [loading, setLoading] = useState(true)
  const [difficultyBusy, setDifficultyBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const report = (cause: unknown) => {
      if (!signal.aborted) setError(friendly(cause, currentLanguage()))
    }
    const loadCards = async () => {
      const ids = new Set<string>()
      for await (const page of studyPages(topicId, signal)) {
        if (signal.aborted) return
        const next = page.cards.filter(card => {
          if (ids.has(card.id)) return false
          ids.add(card.id)
          return true
        })
        setQuestions(current => current.concat(next))
        setTotal(page.total ?? ids.size)
      }
      if (signal.aborted) return
      setTotal(ids.size)
      setStudied(tracker.reconcile(ids))
    }
    void getStudyImageIds(topicId, signal).then(ids => {
      if (!signal.aborted) setImageIds(ids)
    }).catch(report)
    void Promise.all([
      getTopic(topicId, signal).then(row => { if (!signal.aborted) setTopic(row) }),
      loadCards()
    ]).catch(report).finally(() => { if (!signal.aborted) setLoading(false) })
    window.addEventListener('pagehide', tracker.flush)
    document.addEventListener('visibilitychange', tracker.flush)
    return () => {
      controller.abort()
      window.removeEventListener('pagehide', tracker.flush)
      document.removeEventListener('visibilitychange', tracker.flush)
      tracker.flush()
    }
  }, [topicId, tracker])

  const question = questions[index]
  useEffect(() => {
    if (topic && question) setStudied(tracker.mark(question.id))
  }, [topic, question?.id, tracker])

  const toggleDifficulty = async () => {
    if (!question || difficultyBusy) return
    setDifficultyBusy(true)
    setActionError('')
    try {
      await setQuestionDifficult(question.id, !question.isDifficult)
      setQuestions(current => current.map(item => item.id === question.id ? { ...item, isDifficult: !item.isDifficult } : item))
    } catch (cause) {
      setActionError(friendly(cause, currentLanguage()))
    } finally {
      setDifficultyBusy(false)
    }
  }

  if (!topic || !questions.length) {
    if (error) return <EmptyState>{error}</EmptyState>
    if (loading) return <EmptyState>{t('loadingQuestions')}</EmptyState>
    return <EmptyState>{topic ? t('noModeQuestions') : t('studyNotFound')}</EmptyState>
  }
  if (!question) return <EmptyState>{t('questionMissing')}</EmptyState>

  const progress = Math.min(studied, total)
  const go = (nextIndex: number) => setIndex(Math.max(0, Math.min(questions.length - 1, nextIndex)))

  return <div className="study-page">
    <div className="study-heading">
      <div>
        <Link to={`/topic/${topic.id}`} className="study-back">← {t('studyBack')}</Link>
        <h1>{topic.name}</h1>
        <p className="muted">{t('studyProgress', { studied: progress, total })}</p>
      </div>
      <button type="button" className="btn study-list-toggle" aria-expanded={listOpen} onClick={() => setListOpen(value => !value)}>
        {listOpen ? t('studyHideCards') : t('studyShowCards')}
      </button>
    </div>
    <div className="study-progress bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={progress}>
      <i style={{ width: `${progress / total * 100}%` }} />
    </div>
    {error && <p className="alert error" role="alert">{error}</p>}
    <div className={`study-layout ${listOpen ? 'list-open' : ''}`}>
      <main className="study-main">
        <article className={`card study-card ${question.isDifficult ? 'is-difficult' : ''}`} key={question.id}>
          <header className="study-card-header">
            <span className="pill">{t('questionOf', { current: index + 1, total })}</span>
            <button type="button" className={`difficulty-toggle ${question.isDifficult ? 'active' : ''}`} aria-pressed={question.isDifficult} onClick={() => void toggleDifficulty()} disabled={difficultyBusy}>
              <BookmarkIcon active={question.isDifficult}/><span>{question.isDifficult ? t('unmarkDifficult') : t('markDifficult')}</span>
            </button>
          </header>
          <h2>{question.text}</h2>
          {imageIds?.has(question.id) && <StudyImage id={question.id} text={question.text} />}
          <div className={`study-type ${question.isMultiple ? 'multiple' : 'single'}`}>
            {question.isMultiple ? t('studyMultipleChoice') : t('studySingleChoice')}
          </div>
          {actionError && <p className="alert error" role="alert">{actionError}</p>}
          <div className="study-options">
            {question.options.map((option, optionIndex) => <div className={`study-option ${option.isCorrect ? 'is-correct' : ''}`} key={`${question.id}-${optionIndex}`}>
              <span className="study-option-mark" aria-hidden="true">{option.isCorrect ? '✓' : ''}</span>
              <span>{option.text}</span>
            </div>)}
          </div>
          <nav className="study-navigation" aria-label={t('studyCards')}>
            <button className="btn" type="button" disabled={index === 0} onClick={() => go(index - 1)}>← {t('studyPrevious')}</button>
            <span className="muted">{index + 1} / {total}</span>
            <button className="btn primary" type="button" disabled={index === questions.length - 1} onClick={() => go(index + 1)}>{t('studyNext')} →</button>
          </nav>
        </article>
      </main>
      <StudyOutline cards={questions} total={total} loading={loading} index={index} onSelect={go} onClose={() => setListOpen(false)} />
    </div>
  </div>
}

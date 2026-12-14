import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import BookmarkIcon from '../components/BookmarkIcon'
import { getTopic, getTopicQuestions, setQuestionDifficult } from '../db/topics'
import { friendly } from '../lib/dbErrors'
import { useI18n } from '../lib/useI18n'
import { currentLanguage } from '../lib/settings'
import { getStudyProgress, markQuestionStudied } from '../lib/studyProgress'
import type { Question, Topic } from '../types/quiz'

export default function StudyPage() {
  const { topicId } = useParams()
  const { t } = useI18n()
  const [topic, setTopic] = useState<Topic | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [studiedIds, setStudiedIds] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [search, setSearch] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [loading, setLoading] = useState(true)
  const [difficultyBusy, setDifficultyBusy] = useState(false)
  const listRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    if (!topicId) {
      setError(t('studyNotFound'))
      setLoading(false)
      return
    }
    void Promise.all([getTopic(topicId), getTopicQuestions(topicId)])
      .then(([loadedTopic, loadedQuestions]) => {
        if (!active) return
        setTopic(loadedTopic)
        setQuestions(loadedQuestions)
        setStudiedIds(getStudyProgress(topicId, loadedQuestions.map(question => question.id)))
      })
      .catch(cause => {
        if (active) setError(friendly(cause, currentLanguage()))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [topicId, t])

  const question = questions[index]
  const matchingIndices = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return questions.map((_, questionIndex) => questionIndex)
    return questions.flatMap((item, questionIndex) => {
      const haystack = [item.text, ...item.options.map(option => option.text)].join(' ').toLocaleLowerCase()
      return haystack.includes(query) ? [questionIndex] : []
    })
  }, [questions, search])

  useEffect(() => {
    if (!topicId || !question) return
    setStudiedIds(current => {
      const next = current.includes(question.id) ? current : markQuestionStudied(topicId, question.id)
      return next
    })
  }, [topicId, question?.id])

  useEffect(() => {
    listRef.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [index, search])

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

  if (loading) return <EmptyState>{t('loadingQuestions')}</EmptyState>
  if (error) return <EmptyState>{error}</EmptyState>
  if (!topic || questions.length === 0) return <EmptyState>{t('noModeQuestions')}</EmptyState>
  if (!question) return <EmptyState>{t('questionMissing')}</EmptyState>

  const progress = Math.min(studiedIds.length, questions.length)
  const go = (nextIndex: number) => setIndex(Math.max(0, Math.min(questions.length - 1, nextIndex)))

  return <div className="study-page">
    <div className="study-heading">
      <div>
        <Link to={`/topic/${topic.id}`} className="study-back">← {t('studyBack')}</Link>
        <h1>{topic.name}</h1>
        <p className="muted">{t('studyProgress', { studied: progress, total: questions.length })}</p>
      </div>
      <button type="button" className="btn study-list-toggle" aria-expanded={listOpen} onClick={() => setListOpen(value => !value)}>
        {listOpen ? t('studyHideCards') : t('studyShowCards')}
      </button>
    </div>
    <div className="study-progress bar" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={progress}>
      <i style={{ width: `${progress / questions.length * 100}%` }} />
    </div>
    <div className={`study-layout ${listOpen ? 'list-open' : ''}`}>
      <main className="study-main">
        <article className={`card study-card ${question.isDifficult ? 'is-difficult' : ''}`} key={question.id}>
          <header className="study-card-header">
            <span className="pill">{t('questionOf', { current: index + 1, total: questions.length })}</span>
            <button type="button" className={`difficulty-toggle ${question.isDifficult ? 'active' : ''}`} aria-pressed={question.isDifficult} onClick={() => void toggleDifficulty()} disabled={difficultyBusy}>
              <BookmarkIcon active={question.isDifficult}/><span>{question.isDifficult ? t('unmarkDifficult') : t('markDifficult')}</span>
            </button>
          </header>
          <h2>{question.text}</h2>
          {question.image && <figure className="study-image"><img src={question.image} alt={question.text} loading="lazy" /></figure>}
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
            <span className="muted">{index + 1} / {questions.length}</span>
            <button className="btn primary" type="button" disabled={index === questions.length - 1} onClick={() => go(index + 1)}>{t('studyNext')} →</button>
          </nav>
        </article>
      </main>
      <aside className="study-outline card" aria-label={t('studyCards')}>
        <div className="study-outline-heading">
          <div><strong>{t('studyCards')}</strong><span className="muted">{matchingIndices.length} / {questions.length}</span></div>
          <button type="button" className="study-outline-close" aria-label={t('studyHideCards')} onClick={() => setListOpen(false)}>×</button>
        </div>
        <label className="study-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={t('studySearchPlaceholder')} aria-label={t('studySearch')} />
        </label>
        <div className="study-question-list">
          {matchingIndices.length === 0 ? <p className="muted study-empty-search">{t('studyNoSearchResults')}</p> : matchingIndices.map(questionIndex => {
            const item = questions[questionIndex]
            if (!item) return null
            return <button ref={questionIndex === index ? listRef : null} data-current={questionIndex === index} className={`study-list-item ${questionIndex === index ? 'active' : ''}`} type="button" key={item.id} onClick={() => { go(questionIndex); setListOpen(false) }}>
              <span className="study-list-index">{questionIndex + 1}</span>
              <span className="study-list-title">{item.text}</span>
              {item.isDifficult && <span className="study-list-bookmark" aria-label={t('difficultCount', { n: 1 })}><BookmarkIcon active/></span>}
            </button>
          })}
        </div>
      </aside>
    </div>
  </div>
}

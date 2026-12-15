import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import QuestionCard from '../components/QuestionCard'
import { getAttempt } from '../db/progress'
import { getTopic, getQuestionsByIds, setQuestionDifficult } from '../db/topics'
import { useI18n } from '../lib/useI18n'
import { currentLanguage } from '../lib/settings'
import { friendly } from '../lib/dbErrors'
import { readAttemptQuizSettings, type QuizSettingsKind } from '../lib/quizSettings'
import { formatElapsed, summarizeAttempt } from '../lib/quizResults'
import type { AnswerOutcome } from '../lib/quizResults'
import { mapOriginalSelectionToDisplay, shuffleQuestionOptions } from '../lib/shuffle'
import type { Attempt, Question, Topic } from '../types/quiz'
import type { ru } from '../lib/locales/ru'

type TranslationKey = keyof typeof ru

export default function ResultPage() {
  const { attemptId } = useParams()
  const location = useLocation()
  const { t } = useI18n()
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [topic, setTopic] = useState<Topic | null>(null)
  const [reviewIndex, setReviewIndex] = useState(0)
  const [loadError, setLoadError] = useState('')
  const routeAttempt = (location.state as { attempt?: Attempt } | null)?.attempt ?? null

  useEffect(() => {
    let active = true
    setLoadError('')
    if (!attemptId) { setLoadError(t('attemptNotFound')); return () => { active = false } }
    const controller = new AbortController()
    const { signal } = controller
    const load = async () => {
      try {
        const saved = routeAttempt?.id === attemptId ? routeAttempt : await getAttempt(attemptId, signal)
        if (!active) return
        if (!saved) throw new Error(t('attemptNotFound'))
        const [allQuestions, topicRow] = await Promise.all([getQuestionsByIds(saved.topic_id, saved.question_ids, signal), getTopic(saved.topic_id, signal)])
        if (active) {
          setAttempt(saved)
          setQuestions(allQuestions)
          setTopic(topicRow)
        }
      } catch (cause) {
        if (active) setLoadError(friendly(cause, currentLanguage()))
      }
    }
    void load()
    return () => { active = false; controller.abort() }
  }, [attemptId, routeAttempt, t])

  const summary = useMemo(() => attempt ? summarizeAttempt(attempt, questions) : null, [attempt, questions])
  const review = summary?.review ?? []
  const currentReview = review[reviewIndex]
  const settingsKind: QuizSettingsKind = attempt?.mode === 'exam' ? 'exam' : 'practice'
  const settings = attempt ? readAttemptQuizSettings(attempt.id, settingsKind) : null
  const displayedReview = currentReview ? shuffleQuestionOptions(currentReview.question, attempt?.id ?? '', settings?.shuffle ?? false) : null
  const displayedReviewSelection = currentReview && displayedReview
    ? mapOriginalSelectionToDisplay(currentReview.selected, displayedReview.displayToOriginal)
    : []

  if (loadError) return <EmptyState>{loadError}</EmptyState>
  if (!attempt || !summary) return <EmptyState>{t('loadingQuestions')}</EmptyState>

  const percentClass = summary.percent > 75 ? 'excellent' : summary.percent >= 50 ? 'good' : summary.percent >= 25 ? 'low' : 'poor'
  const outcomeKey: Record<AnswerOutcome, TranslationKey> = {
    correct: 'quizResultCorrect',
    partial: 'quizResultPartial',
    wrong: 'quizResultWrong'
  }
  const toggleReviewMark = () => {
    if (!currentReview) return
    const questionId = currentReview.question.id
    const nextValue = !currentReview.question.isDifficult
    void setQuestionDifficult(questionId, nextValue)
      .then(() => setQuestions(current => current.map(item => item.id === questionId ? { ...item, isDifficult: nextValue } : item)))
      .catch(cause => setLoadError(friendly(cause, currentLanguage())))
  }

  return <main className="quiz-result-page">
    <div className="quiz-session-topline"><Link to={`/topic/${encodeURIComponent(attempt.topic_id)}`}>← {t('backToTopic')}</Link><span className="pill">{topic?.name ?? t('result')}</span></div>
    <header className={`quiz-result-hero ${percentClass}`}>
      <span className="quiz-result-eyebrow">{t('result')}</span>
      <h1>{attempt.mode === 'exam' ? t('examModeTitle') : t('quizCompleted')}</h1>
      <p>{topic?.name ?? t('result')}</p>
      <div className="quiz-result-score"><strong>{summary.percent}%</strong><span>{t('quizScore', { correct: summary.correct, total: attempt.question_ids.length })}</span></div>
      {(attempt.mode === 'exam' || settings?.timerEnabled) && <p className="quiz-result-time">◷ {t('quizElapsed')}: <strong>{formatElapsed(summary.elapsedMs)}</strong></p>}
    </header>

    <section className="quiz-result-stats" aria-label={t('result')}>
      <article className="card result-stat correct"><span>{t('quizResultCorrect')}</span><strong>{summary.correct}</strong></article>
      <article className="card result-stat partial"><span>{t('quizResultPartial')}</span><strong>{summary.partial}</strong></article>
      <article className="card result-stat wrong"><span>{t('quizResultWrong')}</span><strong>{summary.wrong}</strong></article>
    </section>

    <section className="quiz-review-section">
      <div className="home-section-heading"><div><h2>{t('reviewMistakes')}</h2><p className="muted">{review.length ? `${reviewIndex + 1} / ${review.length}` : t('reviewEmpty')}</p></div></div>
      {currentReview && <>
        <div className="quiz-review-toolbar">
          <span className={`review-outcome-pill ${currentReview.outcome}`}>{t(outcomeKey[currentReview.outcome])}</span>
          <div className="quiz-review-controls">
            <button className="btn" type="button" aria-label={t('studyPrevious')} disabled={reviewIndex === 0} onClick={() => setReviewIndex(index => Math.max(0, index - 1))}>←</button>
            <button className="btn" type="button" aria-label={t('studyNext')} disabled={reviewIndex >= review.length - 1} onClick={() => setReviewIndex(index => Math.min(review.length - 1, index + 1))}>→</button>
          </div>
        </div>
        {displayedReview && <QuestionCard
            question={displayedReview.question}
            selected={displayedReviewSelection}
            checked
            showCheckButton={false}
            onToggle={() => undefined}
            onDifficulty={toggleReviewMark}
            headerRight={<span className={`review-outcome-pill ${currentReview.outcome}`}>{t(outcomeKey[currentReview.outcome])}</span>}
          />}
      </>}
    </section>
    <Link className="btn primary quiz-result-back" to={`/topic/${encodeURIComponent(attempt.topic_id)}`}>{t('backToTopic')}</Link>
  </main>
}

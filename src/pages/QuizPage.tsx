import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import QuestionCard from '../components/QuestionCard'
import ProgressBar from '../components/ProgressBar'
import { getAttempt, pickQuestionIds, saveAnswer, startAttempt } from '../db/progress'
import { getQuestionsByIds, getTopicQuestions, setQuestionDifficult } from '../db/topics'
import { loadExamQuestions } from '../db/exam'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/useI18n'
import { currentLanguage } from '../lib/settings'
import { friendly } from '../lib/dbErrors'
import { decodeQuizSettings, readAttemptQuizSettings, writeAttemptQuizSettings, type QuizSettings, type QuizSettingsKind } from '../lib/quizSettings'
import { evaluateAnswer, formatElapsed, type AnswerOutcome } from '../lib/quizResults'
import { mapOriginalSelectionToDisplay, shuffleQuestionOptions } from '../lib/shuffle'
import { isRecord, sameIndexSet } from '../lib/safe'
import type { Attempt, Question, QuizMode } from '../types/quiz'
import type { ru } from '../lib/locales/ru'

type TranslationKey = keyof typeof ru

const modeKeys: Record<QuizMode, TranslationKey> = {
  learning: 'modeLearning',
  exam: 'modeExam',
  difficult: 'markedQuestions',
  mistakes: 'modeMistakes'
}

function isQuizMode(value: string | undefined): value is QuizMode {
  return value === 'learning' || value === 'exam' || value === 'difficult' || value === 'mistakes'
}

function toOriginalSelection(displaySelection: number[], displayToOriginal: number[]): number[] {
  return displaySelection.flatMap(index => {
    const original = displayToOriginal[index]
    return original === undefined ? [] : [original]
  })
}

export default function QuizPage() {
  const { topicId, chapterId, mode: routeMode, attemptId } = useParams()
  const { search, state } = useLocation()
  const study = new URLSearchParams(search).get('study')
  const navigate = useNavigate()
  const { t } = useI18n()
  const modeFromRoute: QuizMode = isQuizMode(routeMode) ? routeMode : 'learning'
  const [questions, setQuestions] = useState<Question[]>([])
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [settings, setSettings] = useState<QuizSettings | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [feedback, setFeedback] = useState<AnswerOutcome | null>(null)
  const [loadError, setLoadError] = useState('')
  const [loadErrorKey, setLoadErrorKey] = useState<TranslationKey | null>(null)
  const [saveError, setSaveError] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const finishedRef = useRef(false)
  const activeKey = `${topicId ?? ''}:${chapterId ?? ''}:${routeMode ?? ''}:${search}:${attemptId ?? ''}`

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    const { signal } = controller
    setReady(false)
    setLoadError('')
    setLoadErrorKey(null)
    setSaveError('')
    setSelected([])
    setFeedback(null)
    finishedRef.current = false

    const prepare = async () => {
      try {
        if (attemptId) {
          const saved = await getAttempt(attemptId, signal)
          if (!active) return
          if (!saved) throw new Error('attempt_not_found')
          if (saved.status === 'finished') {
            navigate(`/result/${saved.id}`, { replace: true })
            return
          }
          const ordered = await getQuestionsByIds(saved.topic_id, saved.question_ids, signal)
          const kind: QuizSettingsKind = saved.mode === 'exam' ? 'exam' : 'practice'
          const savedSettings = readAttemptQuizSettings(saved.id, kind)
          if (active) {
            setQuestions(ordered)
            setAttempt(saved)
            setSettings(savedSettings)
            const currentId = saved.question_ids[saved.current_index]
            const currentQuestion = ordered[saved.current_index]
            const optionOrder = currentQuestion ? shuffleQuestionOptions(currentQuestion, saved.id, savedSettings.shuffle) : null
            setSelected(currentId && optionOrder ? mapOriginalSelectionToDisplay(saved.answers[currentId]?.selected ?? [], optionOrder.displayToOriginal) : [])
            setReady(true)
          }
          return
        }

        if (!topicId || !isQuizMode(routeMode)) throw new Error('question_missing')
        const kind: QuizSettingsKind = routeMode === 'exam' ? 'exam' : 'practice'
        const launchSettings = decodeQuizSettings(search, kind)
        const { questionCount, shuffle: randomize } = launchSettings
        const chapter = chapterId === 'all' ? null : chapterId
        let picked: Question[]
        if (routeMode === 'learning' && !chapter && study) {
          const ids: unknown = state?.studyIds
          if (!Array.isArray(ids) || !ids.length || ids.length !== questionCount ||
            !ids.every(id => typeof id === 'string') || new Set(ids).size !== ids.length) {
            navigate('/', { replace: true })
            return
          }
          picked = await getQuestionsByIds(topicId, ids, signal)
        } else if (routeMode === 'exam' && !chapter) {
          picked = await loadExamQuestions(topicId, launchSettings, search, state?.examIds, signal)
        } else {
          const [candidates, mistakes] = await Promise.all([
            getTopicQuestions(topicId, chapter, {
              signal, markedOnly: routeMode === 'difficult',
              limit: randomize || routeMode === 'mistakes' ? undefined : questionCount
            }),
            routeMode === 'mistakes' ? supabase!.rpc('my_mistake_ids').abortSignal(signal) : null
          ])
          if (mistakes?.error) throw mistakes.error
          const rows: unknown = mistakes?.data
          const mistakeIds = new Set(Array.isArray(rows) ? rows.flatMap(row =>
            isRecord(row) && typeof row.question_id === 'string' ? [row.question_id] : []) : [])
          const eligible = mistakes ? candidates.filter(question => mistakeIds.has(question.id)) : candidates
          picked = pickQuestionIds(eligible, 'learning', questionCount, randomize)
        }
        if (!active) return
        if (picked.length === 0) {
          if (active) {
            setQuestions([])
            setSettings(launchSettings)
            setReady(true)
          }
          return
        }
        const created = await startAttempt(topicId, picked, routeMode, chapterId && chapterId !== 'all' ? chapterId : null)
        writeAttemptQuizSettings(created.id, launchSettings)
        if (active) {
          setQuestions(picked)
          setAttempt(created)
          setSettings(launchSettings)
          setReady(true)
        }
      } catch (cause) {
        if (active) {
          const code = cause instanceof Error ? cause.message : ''
          if (code === 'attempt_not_found') setLoadErrorKey('attemptNotFound')
          else if (code === 'question_missing') setLoadErrorKey('questionMissing')
          else setLoadError(friendly(cause, currentLanguage()))
          setReady(true)
        }
      }
    }

    void prepare()
    return () => { active = false; controller.abort() }
  }, [activeKey, attemptId, chapterId, navigate, routeMode, search, state, study, topicId])

  useEffect(() => {
    if (!attempt || attempt.mode !== 'exam') return
    const interval = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(interval)
  }, [attempt?.mode])

  const currentIndex = attempt?.current_index ?? 0
  const question = questions[currentIndex]
  const attemptMode = attempt?.mode ?? modeFromRoute
  const isExam = attemptMode === 'exam'
  const shuffled = useMemo(() => question && attempt && settings
    ? shuffleQuestionOptions(question, attempt.id, settings.shuffle)
    : null, [attempt?.id, question, settings?.shuffle])
  const displayedSelection = selected

  const saveSelection = useCallback(async (currentAttempt: Attempt, currentQuestion: Question, originalSelection: number[]) => {
    const prior = currentAttempt.answers[currentQuestion.id]?.selected
    if ((!prior && originalSelection.length === 0) || (prior && sameIndexSet(prior, originalSelection))) return currentAttempt
    return saveAnswer(currentAttempt, currentQuestion, originalSelection)
  }, [])

  const finishAttempt = useCallback(async (sourceAttempt: Attempt | null = attempt, sourceQuestion: Question | undefined = question, sourceSelection?: number[]) => {
    if (!sourceAttempt || !sourceQuestion || finishedRef.current || !settings) return
    finishedRef.current = true
    setBusy(true)
    setSaveError('')
    try {
      const originalSelection = sourceSelection ?? (shuffled ? toOriginalSelection(selected, shuffled.displayToOriginal) : selected)
      const latest = await saveSelection(sourceAttempt, sourceQuestion, originalSelection)
      const finishedAt = Date.now()
      const completed: Attempt = { ...latest, status: 'finished', finished_at: finishedAt }
      const { error } = await supabase!.from('attempts').update({ status: 'finished', finished_at: finishedAt }).eq('id', sourceAttempt.id)
      if (error) throw error
      setAttempt(completed)
      navigate(`/result/${sourceAttempt.id}`, { replace: Boolean(study), state: { attempt: completed } })
    } catch (cause) {
      finishedRef.current = false
      setSaveError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }, [attempt, navigate, question, saveSelection, selected, settings, shuffled, study])

  useEffect(() => {
    if (!attempt || !settings || attempt.mode !== 'exam' || attempt.status !== 'in_progress') return
    const deadline = attempt.started_at + settings.timeLimitMinutes * 60_000
    if (deadline <= now) void finishAttempt()
  }, [attempt, finishAttempt, now, settings])

  if (loadErrorKey) return <EmptyState>{t(loadErrorKey)}</EmptyState>
  if (loadError) return <EmptyState>{loadError}</EmptyState>
  if (!ready || !settings) return <EmptyState>{t('loadingQuestions')}</EmptyState>
  if (!attempt || questions.length === 0) return <EmptyState>
    {t('noModeQuestions')}
    {topicId && <p><Link to={`/topic/${encodeURIComponent(topicId)}`}>← {t('backToTopic')}</Link></p>}
  </EmptyState>
  if (!question || !shuffled) return <EmptyState>{t('questionMissing')}</EmptyState>

  const remainingMs = isExam ? Math.max(0, attempt.started_at + settings.timeLimitMinutes * 60_000 - now) : 0
  const checkAnswer = async () => {
    if (!settings.instantCheck || !selected.length || busy) return
    setBusy(true)
    setSaveError('')
    try {
      const originalSelection = toOriginalSelection(selected, shuffled.displayToOriginal)
      const updated = await saveSelection(attempt, question, originalSelection)
      setAttempt(updated)
      setFeedback(evaluateAnswer(question, originalSelection))
    } catch (cause) {
      setSaveError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }

  const moveTo = async (targetIndex: number) => {
    if (targetIndex < 0 || targetIndex > questions.length || targetIndex === currentIndex || busy) return
    setBusy(true)
    setSaveError('')
    try {
      const originalSelection = toOriginalSelection(selected, shuffled.displayToOriginal)
      const latest = await saveSelection(attempt, question, originalSelection)
      if (targetIndex >= questions.length) {
        setAttempt(latest)
        setBusy(false)
        await finishAttempt(latest, question, originalSelection)
        return
      }
      const target = questions[targetIndex]
      if (!target) return
      const targetSelected = latest.answers[target.id]?.selected ?? []
      const targetDisplay = shuffleQuestionOptions(target, attempt.id, settings.shuffle)
      const { error } = await supabase!.from('attempts').update({ current_index: targetIndex }).eq('id', attempt.id)
      if (error) throw error
      setAttempt({ ...latest, current_index: targetIndex })
      setSelected(mapOriginalSelectionToDisplay(targetSelected, targetDisplay.displayToOriginal))
      setFeedback(null)
    } catch (cause) {
      setSaveError(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }

  const toggleMarked = () => {
    const nextValue = !question.isDifficult
    setQuestions(current => current.map(item => item.id === question.id ? { ...item, isDifficult: nextValue } : item))
    void setQuestionDifficult(question.id, nextValue)
      .catch(cause => {
        setQuestions(current => current.map(item => item.id === question.id && item.isDifficult === nextValue ? { ...item, isDifficult: !nextValue } : item))
        setSaveError(friendly(cause, currentLanguage()))
      })
  }

  const checkOutcomeTitle: Record<AnswerOutcome, TranslationKey> = {
    correct: 'quizResultCorrect',
    partial: 'quizResultPartial',
    wrong: 'quizResultWrong'
  }

  return <main className="quiz-session">
    <div className="quiz-session-topline"><Link to={study ? '/' : `/topic/${encodeURIComponent(attempt.topic_id)}`}>← {t('back')}</Link>
      <span className="pill">{t(study === 'review' ? 'studyReview' : study === 'plan' ? 'studyPlan' : modeKeys[attemptMode])}</span>
    </div>
    <h1>{t('questionOf', { current: currentIndex + 1, total: questions.length })}</h1>
    <ProgressBar value={(currentIndex + 1) / questions.length * 100} current={currentIndex} total={questions.length} onSeek={index => void moveTo(index)} label={t('quizProgress')}/>
    <QuestionCard
      question={shuffled.question}
      selected={displayedSelection}
      onDifficulty={toggleMarked}
      checked={feedback !== null}
      busy={busy}
      showCheckButton={settings.instantCheck}
      onCheck={() => void checkAnswer()}
      onToggle={index => {
        const nextSelection = shuffled.question.isMultiple
          ? selected.includes(index) ? selected.filter(item => item !== index) : [...selected, index]
          : selected.includes(index) ? [] : [index]
        setSelected(nextSelection)
        setFeedback(null)
      }}
      headerRight={isExam
        ? <output className="quiz-exam-timer" aria-label={t('timeLimit')}>{formatElapsed(remainingMs)}</output>
        : undefined}
      footer={<nav className="quiz-navigation quiz-navigation-inline" aria-label={t('quizNavigation')}>
        <button className="btn" type="button" disabled={currentIndex === 0 || busy} onClick={() => void moveTo(currentIndex - 1)}>← {t('studyPrevious')}</button>
        <button className="btn" type="button" disabled={busy} onClick={() => void moveTo(currentIndex + 1)}>{currentIndex + 1 === questions.length ? t('finish') : t('studyNext')} →</button>
      </nav>}
    />
    {feedback && <div className={`quiz-feedback ${feedback === 'wrong' ? 'incorrect' : feedback}`} role="status">{t(checkOutcomeTitle[feedback])}</div>}
    {saveError && <p className="alert error" role="alert">{saveError}</p>}
  </main>
}

import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import ProgressBar from '../components/ProgressBar'
import QuestionCard from '../components/QuestionCard'
import { getAttempt, pickQuestionIds, saveAnswer, startAttempt } from '../db/progress'
import { getTopicQuestions, setQuestionDifficult } from '../db/topics'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/useI18n'
import { currentLanguage, readSetting, writeSetting } from '../lib/settings'
import { friendly } from '../lib/dbErrors'
import { mapOriginalSelectionToDisplay, shuffleQuestionOptions } from '../lib/shuffle'
import type { Attempt, Question, QuizMode } from '../types/quiz'

const modeTranslation = { learning: 'modeLearning', exam: 'modeExam', difficult: 'modeDifficult', mistakes: 'modeMistakes' } as const

export default function QuizPage() {
  const { topicId, chapterId, mode, attemptId } = useParams()
  const { t } = useI18n()
  const navigate = useNavigate()
  const quizMode = (mode ?? 'learning') as QuizMode
  const [questions, setQuestions] = useState<Question[]>([])
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [feedback, setFeedback] = useState<string | null>(null)
  const [loadError, setLoadError] = useState('')
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [shuffleAnswers, setShuffleAnswers] = useState(true)

  useEffect(() => {
    let active = true
    setReady(false)
    setLoadError('')
    const prepare = async () => {
      try {
        if (attemptId) {
          const saved = await getAttempt(attemptId)
          if (!saved) { if (active) setReady(true); return }
          const all = await getTopicQuestions(saved.topic_id)
          const byId = new Map(all.map(question => [question.id, question]))
          const ordered = saved.question_ids.flatMap(id => {
            const question = byId.get(id)
            return question ? [question] : []
          })
          const storedShuffle = readSetting<boolean | null>(`shuffle-attempt:${saved.id}`, null)
          const useShuffle = storedShuffle ?? readSetting<boolean>('shuffle-quizzes', true)
          if (storedShuffle === null) writeSetting(`shuffle-attempt:${saved.id}`, useShuffle)
          if (active) {
            setQuestions(ordered)
            setAttempt(saved)
            setShuffleAnswers(useShuffle)
            const savedQuestionId = saved.question_ids[saved.current_index]
            const originalSelection = savedQuestionId ? saved.answers[savedQuestionId]?.selected ?? [] : []
            const currentQuestion = ordered[saved.current_index]
            const shuffled = currentQuestion ? shuffleQuestionOptions(currentQuestion, saved.id, useShuffle) : null
            setSelected(shuffled ? mapOriginalSelectionToDisplay(originalSelection, shuffled.displayToOriginal) : [])
            setReady(true)
          }
          return
        }
        if (!topicId) { if (active) setReady(true); return }
        const all = await getTopicQuestions(topicId)
        let candidates = chapterId && chapterId !== 'all' ? all.filter(question => question.chapterId === chapterId) : all
        if (quizMode === 'mistakes') {
          const { data } = await supabase?.from('answer_log').select('question_id').eq('is_correct', false) ?? { data: [] }
          const ids = new Set((data ?? []).map(row => String(row.question_id)))
          candidates = candidates.filter(question => ids.has(question.id))
        }
        const useShuffle = readSetting<boolean>('shuffle-quizzes', true)
        const picked = pickQuestionIds(candidates, quizMode, 50, useShuffle)
        if (active) {
          setQuestions(picked)
          setShuffleAnswers(useShuffle)
          if (picked.length > 0) {
            const created = await startAttempt(topicId, picked, quizMode, chapterId && chapterId !== 'all' ? chapterId : null)
            writeSetting(`shuffle-attempt:${created.id}`, useShuffle)
            setAttempt(created)
          }
          setReady(true)
        }
      } catch (error) {
        if (active) { setQuestions([]); setLoadError(friendly(error, currentLanguage())); setReady(true) }
      }
    }
    void prepare()
    return () => { active = false }
  }, [topicId, chapterId, quizMode, attemptId])

  const question = questions[attempt?.current_index ?? 0]
  const shuffled = question && attempt ? shuffleQuestionOptions(question, attempt.id, shuffleAnswers) : null
  const displayQuestion = shuffled?.question
  const currentTopicId = attempt?.topic_id ?? topicId

  if (loadError) return <EmptyState>{loadError}</EmptyState>
  if (!ready) return <EmptyState>{t('loadingQuestions')}</EmptyState>
  if (!attempt || questions.length === 0) return <EmptyState>{t('noModeQuestions')}</EmptyState>
  if (!question || !displayQuestion || !shuffled) return <EmptyState>{t('questionMissing')}</EmptyState>

  const selectQuestion = (target: number) => {
    const bounded = Math.max(0, Math.min(questions.length - 1, target))
    const targetQuestion = questions[bounded]
    if (!targetQuestion) return
    const targetOrder = shuffleQuestionOptions(targetQuestion, attempt.id, shuffleAnswers)
    const savedSelection = attempt.answers[targetQuestion.id]?.selected ?? []
    setSelected(mapOriginalSelectionToDisplay(savedSelection, targetOrder.displayToOriginal))
    setFeedback(null)
    setAttempt(previous => previous ? { ...previous, current_index: bounded } : previous)
    void supabase?.from('attempts').update({ current_index: bounded }).eq('id', attempt.id)
  }

  const checkAnswer = async () => {
    if (!selected.length || !shuffled) return
    setBusy(true)
    try {
      const originalSelection = selected.flatMap(displayIndex => {
        const originalIndex = shuffled.displayToOriginal[displayIndex]
        return originalIndex === undefined ? [] : [originalIndex]
      })
      const updated = await saveAnswer(attempt, question, originalSelection)
      setAttempt(updated)
      const correct = question.options.flatMap((option, index) => option.isCorrect ? [index] : [])
      setFeedback(attempt.mode === 'exam' ? t('answerSaved') : originalSelection.length === correct.length && originalSelection.every(index => correct.includes(index)) ? t('correctFeedback') : originalSelection.some(index => correct.includes(index)) ? 'Частично верно' : t('wrongFeedback'))
    } catch (error) { setFeedback(friendly(error, currentLanguage())) }
    finally { setBusy(false) }
  }

  const nextQuestion = () => {
    if (attempt.current_index + 1 >= questions.length) {
      const finished = { ...attempt, status: 'finished' as const, finished_at: Date.now() }
      setAttempt(finished)
      void supabase?.from('attempts').update({ status: 'finished', finished_at: finished.finished_at }).eq('id', attempt.id)
      navigate(`/result/${attempt.id}`, { state: { attempt: finished } })
      return
    }
    selectQuestion(attempt.current_index + 1)
  }

  return <>
    <div className="row"><Link to={`/topic/${currentTopicId ?? ''}`}>← {t('back')}</Link><span className="pill">{t(modeTranslation[attempt.mode])}</span></div>
    <h1>{t('questionOf', { current: attempt.current_index + 1, total: questions.length })}</h1>
    <ProgressBar value={(attempt.current_index + 1) / questions.length * 100} current={attempt.current_index} total={questions.length} label={t('quizProgress')} onSeek={selectQuestion} />
    <QuestionCard question={displayQuestion} selected={selected} onDifficulty={() => void setQuestionDifficult(question.id, !question.isDifficult).then(() => setQuestions(items => items.map(item => item.id === question.id ? { ...item, isDifficult: !item.isDifficult } : item)))} checked={Boolean(feedback)} busy={busy} onCheck={() => void checkAnswer()} onToggle={index => {
      if (feedback) return
      setSelected(displayQuestion.isMultiple ? selected.includes(index) ? selected.filter(value => value !== index) : [...selected, index] : [index])
    }} />
    <nav className="quiz-navigation" aria-label={t('quizProgress')}>
      <button className="btn" disabled={attempt.current_index === 0} onClick={() => selectQuestion(attempt.current_index - 1)}>← {t('back')}</button>
      <button className="btn" onClick={nextQuestion}>{attempt.current_index + 1 >= questions.length ? t('finish') : `${t('next')} →`}</button>
    </nav>
    {feedback && <div className={`quiz-feedback ${feedback === t('correctFeedback') ? 'correct' : feedback === t('wrongFeedback') ? 'incorrect' : 'partial'}`} role="status">{feedback === t('correctFeedback') ? '✓ Верно' : feedback === t('wrongFeedback') ? '× Неверно' : '◐ Частично верно'}</div>}
  </>
}

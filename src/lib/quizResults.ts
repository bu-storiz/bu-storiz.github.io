import type { Attempt, Question } from '../types/quiz'
import { sameIndexSet } from './safe'

export type AnswerOutcome = 'correct' | 'partial' | 'wrong'

export interface QuizOutcomeSummary {
  correct: number
  partial: number
  wrong: number
  review: Array<{ question: Question; outcome: AnswerOutcome; selected: number[] }>
  elapsedMs: number
  percent: number
}

export function evaluateAnswer(question: Question, selected: number[]): AnswerOutcome {
  const correct = question.options.flatMap((option, index) => option.isCorrect ? [index] : [])
  if (correct.length === 0 || selected.length === 0) return 'wrong'
  if (sameIndexSet(correct, selected)) return 'correct'
  return selected.some(index => correct.includes(index)) ? 'partial' : 'wrong'
}

export function summarizeAttempt(attempt: Attempt, allQuestions: Question[]): QuizOutcomeSummary {
  const byId = new Map(allQuestions.map(question => [question.id, question]))
  let correct = 0
  let partial = 0
  let wrong = 0
  const review: QuizOutcomeSummary['review'] = []

  for (const id of attempt.question_ids) {
    const question = byId.get(id)
    if (!question) continue
    const selected = attempt.answers[id]?.selected ?? []
    const outcome = evaluateAnswer(question, selected)
    if (outcome === 'correct') correct += 1
    else if (outcome === 'partial') partial += 1
    else wrong += 1
    if (outcome !== 'correct') review.push({ question, outcome, selected })
  }

  const total = correct + partial + wrong
  const completedAt = attempt.finished_at ?? Date.now()
  return {
    correct,
    partial,
    wrong,
    review,
    elapsedMs: Math.max(0, completedAt - attempt.started_at),
    percent: total > 0 ? Math.round(correct / total * 100) : 0
  }
}

export function formatElapsed(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor(totalSeconds % 3600 / 60)
  const seconds = totalSeconds % 60
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${minutes}:${String(seconds).padStart(2, '0')}`
}

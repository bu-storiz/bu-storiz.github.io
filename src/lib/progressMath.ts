import type { Question } from '../types/quiz'
import { sameIndexSet } from './safe'
export const cleanSelection = (value: unknown): number[] => Array.isArray(value) ? [...new Set(value.filter((n): n is number => Number.isInteger(n) && n >= 0))] : []
export const isAnswerCorrect = (question: Question, selected: readonly number[]): boolean => sameIndexSet(selected, question.options.flatMap((o,i)=>o.isCorrect?[i]:[]))
export const percent = (correct: number, total: number): number => total ? Math.round(100*correct/total) : 0

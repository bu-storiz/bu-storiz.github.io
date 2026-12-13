import type { Question } from '../types/quiz'

export interface ShuffledQuestion {
  question: Question
  displayToOriginal: number[]
}

function seededRandom(seedText: string): () => number {
  let seed = 2166136261
  for (let index = 0; index < seedText.length; index += 1) {
    seed ^= seedText.charCodeAt(index)
    seed = Math.imul(seed, 16777619)
  }
  return () => {
    seed += 0x6d2b79f5
    let value = seed
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffleQuestionOptions(question: Question, attemptId: string, enabled: boolean): ShuffledQuestion {
  const displayToOriginal = question.options.map((_, index) => index)
  if (enabled) {
    const random = seededRandom(`${attemptId}:${question.id}:answers`)
    for (let index = displayToOriginal.length - 1; index > 0; index -= 1) {
      const target = Math.floor(random() * (index + 1))
      const currentIndex = displayToOriginal[index]
      const targetIndex = displayToOriginal[target]
      if (currentIndex !== undefined && targetIndex !== undefined) {
        displayToOriginal[index] = targetIndex
        displayToOriginal[target] = currentIndex
      }
    }
  }
  return {
    question: { ...question, options: displayToOriginal.map(index => question.options[index]).filter(option => option !== undefined) },
    displayToOriginal
  }
}

export function mapOriginalSelectionToDisplay(selected: number[], displayToOriginal: number[]): number[] {
  return displayToOriginal.flatMap((originalIndex, displayIndex) => selected.includes(originalIndex) ? [displayIndex] : [])
}

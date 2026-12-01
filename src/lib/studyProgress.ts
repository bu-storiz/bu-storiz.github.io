const progressKey = (topicId: string): string => `med-quiz:study-progress:${topicId}`

export function getStudyProgress(topicId: string, questionIds?: readonly string[]): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(progressKey(topicId)) ?? '[]')
    if (!Array.isArray(stored)) return []
    const validIds = stored.filter((value): value is string => typeof value === 'string')
    if (!questionIds) return [...new Set(validIds)]
    const existing = new Set(questionIds)
    return [...new Set(validIds)].filter(id => existing.has(id))
  } catch {
    return []
  }
}

export function markQuestionStudied(topicId: string, questionId: string): string[] {
  const next = [...new Set([...getStudyProgress(topicId), questionId])]
  try {
    localStorage.setItem(progressKey(topicId), JSON.stringify(next))
  } catch {
    // Keep the current session usable when browser storage is unavailable.
  }
  return next
}

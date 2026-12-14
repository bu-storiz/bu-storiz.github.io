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

export function createStudyProgress(topicId: string) {
  const studied = new Set(getStudyProgress(topicId))
  let pending: number | undefined

  function flush() {
    if (pending === undefined) return
    window.clearTimeout(pending)
    pending = undefined
    try {
      // Include cards opened in other tabs since this topic was loaded.
      const merged = new Set([...getStudyProgress(topicId), ...studied])
      localStorage.setItem(progressKey(topicId), JSON.stringify([...merged]))
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }

  return {
    flush,
    mark(id: string) {
      if (!studied.has(id)) {
        studied.add(id)
        window.clearTimeout(pending)
        pending = window.setTimeout(flush, 350)
      }
      return studied.size
    },
    reconcile(ids: Set<string>) {
      for (const id of studied) if (!ids.has(id)) studied.delete(id)
      return studied.size
    }
  }
}

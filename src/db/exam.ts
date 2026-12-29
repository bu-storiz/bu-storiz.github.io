import { shuffle } from '../lib/safe'
import type { QuizSettings } from '../lib/quizSettings'
import { getQuestionsByIds, getTopicQuestionIndex, getTopicQuestions, type QuestionIndexRow } from './topics'

// null denotes the whole topic. An empty custom selection must never widen the exam.
export function chooseExamIds(index: QuestionIndexRow[], chapters: string[] | null, settings: QuizSettings) {
  let pool = index
  if (chapters !== null) {
    // Map insertion order follows the topic, and the index is ordered within each chapter.
    const groups = new Map<string, QuestionIndexRow[]>()
    for (const id of chapters) groups.set(id, [])
    for (const question of index) groups.get(question.chapter_id)?.push(question)
    pool = Array.from(groups.values()).flat()
  }
  return (settings.shuffle ? shuffle(pool) : pool).slice(0, settings.questionCount).map(row => row.id)
}

export async function loadExamQuestions(
  topicId: string, settings: QuizSettings, search: string, preparedIds: unknown, signal: AbortSignal
) {
  const filters = new URLSearchParams(search).getAll('quiz')
  const chapters = filters.length ? [...new Set(filters)] : null
  if (!chapters && !settings.shuffle) {
    return getTopicQuestions(topicId, null, { signal, limit: settings.questionCount })
  }

  const allowed = chapters && new Set(chapters)
  const load = async (ids: string[]) => {
    const rows = await getQuestionsByIds(topicId, ids, signal)
    return allowed ? rows.filter(row => row.chapterId && allowed.has(row.chapterId)) : rows
  }
  if (Array.isArray(preparedIds) && preparedIds.length > 0 && preparedIds.length <= settings.questionCount
      && preparedIds.every(id => typeof id === 'string') && new Set(preparedIds).size === preparedIds.length) {
    const questions = await load(preparedIds)
    if (questions.length === preparedIds.length || signal.aborted) return questions
  }

  // Rebuild on a direct visit or after a deletion, respecting the same quiz filter.
  const index = await getTopicQuestionIndex(topicId, signal)
  return load(chooseExamIds(index, chapters, settings))
}

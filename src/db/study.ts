import { supabase } from '../lib/supabase'
import { studyDay, summarizeStudy, type StudyAnswer, type StudyQuestion } from '../lib/study'
import { dataRevision } from '../lib/useLive'
import type { Option } from '../types/quiz'
import { collect, questionIdBatches } from './topics'

// A short-lived index keeps repeated trips to the home page inexpensive.
// Never cache question text, images, answer keys or another account's progress.
let indexCache: { key: string; time: number; rows: StudyQuestion[] } | undefined

async function loadIndex(owner: string, topicKey: string, signal: AbortSignal) {
  const key = JSON.stringify([owner, dataRevision(), topicKey])
  if (indexCache?.key === key && Date.now() - indexCache.time < 120_000) return indexCache.rows
  const rows = await collect<StudyQuestion>(({ from, to, count }) =>
    supabase!.from('questions').select('id,topic_id,is_multiple', { count }).eq('owner_id', owner)
      .order('id').range(from, to).abortSignal(signal))
  if (!signal.aborted) indexCache = { key, rows, time: Date.now() }
  return rows
}

// The log records a boolean. Only recent misses can still be waiting for the
// second day, so we need the original options only for those ambiguous answers.
async function findPartial(answers: StudyAnswer[], questions: StudyQuestion[], owner: string, today: number, signal: AbortSignal) {
  const misses = new Map<string, number[]>()
  for (let i = answers.length - 1; i >= 0; i--) {
    const answer = answers[i]!
    const day = studyDay(answer.answered_at)
    if (day < today - 1) break
    if (day > today || !answer.selected?.length || misses.has(answer.question_id)) continue
    misses.set(answer.question_id, answer.is_correct ? [] : answer.selected)
  }
  const ids = questions.filter(q => {
    const selected = misses.get(q.id)
    return selected?.length && (q.is_multiple || selected.length > 1)
  }).map(q => q.id)
  const partial = new Set<string>()
  for (const batch of questionIdBatches(ids)) {
    const rows = await collect<{ id: string; options: Option[] }>(({ from, to, count }) =>
      supabase!.from('questions').select('id,options', { count }).eq('owner_id', owner)
        .in('id', batch).order('id').range(from, to).abortSignal(signal))
    for (const row of rows) {
      if (misses.get(row.id)?.some(index => row.options[index]?.isCorrect)) partial.add(row.id)
    }
  }
  return partial
}

let previous: {
  questions: StudyQuestion[]
  today: number
  count: number
  newest: number
  summary: ReturnType<typeof summarizeStudy>
} | undefined

export async function loadStudy(owner: string, topicKey: string, today: number, signal: AbortSignal) {
  const index = loadIndex(owner, topicKey, signal)
  // save_answer inserts a new identity even on edits. Check the newest id
  // and row count before fetching the whole log again on a return visit.
  const cached = previous
  const checkCache = async () => {
    if (!cached || cached.today !== today || cached.questions !== await index) return false
    const { data, count, error } = await supabase!.from('answer_log').select('id', { count: 'exact' })
      .eq('owner_id', owner).order('id', { ascending: false }).limit(1).abortSignal(signal)
    if (error) throw error
    return count === cached.count && (data?.[0]?.id ?? 0) === cached.newest
  }
  const [questions, answers, finished] = await Promise.all([
    index,
    checkCache().then(hit => hit ? null : collect<StudyAnswer & { id: number }>(({ from, to, count }) =>
      supabase!.from('answer_log').select('id,question_id,is_correct,selected,answered_at', { count })
        .eq('owner_id', owner).order('answered_at').order('id').range(from, to).abortSignal(signal))),
    supabase!.from('attempts').select('id', { head: true, count: 'exact' })
      .eq('owner_id', owner).eq('status', 'finished').gt('total', 0).abortSignal(signal)
  ])
  if (finished.error) throw finished.error
  if (!answers) return { ...cached!.summary, finished: finished.count ?? 0 }
  const partial = await findPartial(answers, questions, owner, today, signal)
  const summary = summarizeStudy({ questions, answers, partial, finished: finished.count ?? 0 }, today)
  const newest = answers.reduce((max, row) => Math.max(max, row.id), 0)
  if (!signal.aborted) previous = { questions, today, count: answers.length, newest, summary }
  return summary
}

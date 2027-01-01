export interface StudyQuestion { id: string; topic_id: string; is_multiple: boolean }
export interface StudyAnswer { question_id: string; is_correct: boolean; selected: number[]; answered_at: number }
export interface ExamPlan { topicId: string; date: string; target: number }
export interface StudyData {
  questions: StudyQuestion[]
  answers: StudyAnswer[]
  partial: Set<string>
  finished: number
}

const DAY = 86_400_000

// Calendar days in the learner's time zone, including dates with 23 or 25 hours.
export function studyDay(time: number) {
  const date = new Date(time)
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY
}

export const dayISO = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

interface QuestionState {
  id: string
  today: boolean
  knownBefore?: boolean
  correct: boolean
  run: number
  lastDay: number
  due: number
}

export interface TopicStudy {
  items: QuestionState[]
  correct: number
  studied: number
  due: string[]
  readiness: number
}

export function summarizeStudy(data: StudyData, today: number) {
  const topics = new Map<string, TopicStudy>()
  const index = new Map<string, QuestionState>()
  for (const question of data.questions) {
    let topic = topics.get(question.topic_id)
    if (!topic) {
      topic = { items: [], correct: 0, studied: 0, readiness: 0, due: [] }
      topics.set(question.topic_id, topic)
    }
    const item = { id: question.id, today: false, correct: false, run: 0, lastDay: -Infinity, due: Infinity }
    topic.items.push(item)
    index.set(item.id, item)
  }

  const activity = new Map<number, number>()
  // The log is chronological. Count a question once per day, even after a retry.
  for (const answer of data.answers) {
    const item = index.get(answer.question_id)
    if (!item || !answer.selected?.length) continue
    const day = studyDay(answer.answered_at)
    if (!Number.isFinite(day) || day > today) continue
    if (day !== item.lastDay) activity.set(day, (activity.get(day) ?? 0) + 1)
    item.today = day === today
    item.lastDay = day
    item.correct = answer.is_correct
    item.run = answer.is_correct ? item.run + 1 : 0
    if (day < today) item.knownBefore = answer.is_correct
  }

  let nextDay = Infinity
  let dueCount = 0
  for (const topic of topics.values()) {
    for (const item of topic.items) {
      if (item.lastDay === -Infinity) continue
      topic.studied++
      if (item.correct) topic.correct++
      const interval = item.run >= 2 ? 14 : item.correct ? 5 : data.partial.has(item.id) ? 2 : 1
      item.due = item.lastDay + interval
      if (item.due > today) nextDay = Math.min(nextDay, item.due)
    }
    topic.readiness = Math.floor(100 * topic.correct / topic.items.length)
    topic.due = topic.items.filter(item => item.due <= today)
      .sort((a, b) => a.due - b.due).map(item => item.id)
    dueCount += topic.due.length
  }
  let streak = 0
  let day = activity.has(today) ? today : today - 1
  while (activity.has(day--)) streak++
  return { topics, activity, streak, nextDay, dueCount, finished: data.finished }
}

export function dailyPlan(topic: TopicStudy, plan: ExamPlan, today: number) {
  const daysLeft = Date.parse(plan.date) / DAY - today
  const days = Math.max(1, daysLeft)
  // Freeze today's quotas at midnight. A quiz taken outside the plan counts too.
  const fresh = topic.items.filter(q => q.knownBefore === undefined)
  const weak = topic.items.filter(q => q.knownBefore === false)
  const seen = topic.items.length - fresh.length
  const newGoal = Math.ceil(fresh.length / days)
  const toImprove = Math.max(0, Math.ceil(seen * plan.target / 100) - (seen - weak.length))
  const retryGoal = Math.ceil(toImprove / days)
  const remaining = (items: QuestionState[], goal: number) =>
    Math.max(0, goal - items.filter(item => item.today).length)
  const retries = remaining(weak, retryGoal)
  const first = remaining(fresh, newGoal)
  const ids = [
    ...weak.filter(q => !q.today).sort((a, b) => a.due - b.due).slice(0, retries),
    ...fresh.filter(q => !q.today).slice(0, first)
  ].map(q => q.id)
  const goal = newGoal + retryGoal
  return { daysLeft, newGoal, retryGoal, goal, done: goal - ids.length, ids }
}

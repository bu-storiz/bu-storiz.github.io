import test from 'node:test'
import assert from 'node:assert/strict'
import { dailyPlan, dayISO, studyDay, summarizeStudy } from '../src/lib/study.ts'

const today = studyDay(new Date(2026, 2, 30, 12).getTime())
const question = (id, topic_id = 'a') => ({ id, topic_id, is_multiple: true })
const answer = (question_id, age, is_correct, selected = [0]) => ({
  question_id, is_correct, selected, answered_at: new Date(2026, 2, 30 - age, 12).getTime()
})
const summary = (questions, answers, partial = []) =>
  summarizeStudy({ questions, answers, partial: new Set(partial), finished: 3 }, today)

test('review intervals are local calendar days, including across DST', () => {
  assert.equal(dayISO(today), '2026-03-30')
  assert.equal(studyDay(new Date(2026, 2, 29, 23, 59).getTime()), today - 1)
  for (const [correct, partial, previous, interval] of [
    [false, false, false, 1], [false, true, false, 2],
    [true, false, false, 5], [true, false, true, 14]
  ]) {
    for (const age of [interval - 1, interval]) {
      const log = [answer('x', age, correct)]
      if (previous) log.unshift(answer('x', 20, true))
      const result = summary([question('x')], log, partial ? ['x'] : [])
      assert.equal(result.dueCount, Number(age === interval))
      if (age < interval) assert.equal(result.nextDay, today + 1)
    }
  }
})

test('a miss breaks the correct run, deleted and unanswered items never affect activity', () => {
  const result = summary([question('a'), question('b'), question('c', 'other')], [
    answer('a', 22, true), answer('a', 10, false), answer('a', 5, true),
    answer('b', 4, false), answer('removed', 2, false), answer('c', 1, true),
    answer('c', 0, false), answer('c', 0, true), answer('b', 0, false, [])
  ])
  assert.equal(result.streak, 2)
  assert.equal(result.activity.get(today), 1)
  assert.equal(result.activity.has(today - 2), false)
  assert.deepEqual(result.topics.get('a').due, ['b','a'])
  assert.equal(result.topics.get('a').readiness, 50)
  assert.equal(result.topics.get('other').readiness, 100)
  assert.equal(result.dueCount, 2)
})

test('streak includes yesterday until midnight, then breaks after a gap', () => {
  const questions = [question('a')]
  const log = [answer('a', 2, true), answer('a', 1, false)]
  assert.equal(summary(questions, log).streak, 2)
  assert.equal(summary(questions, log.slice(0, 1)).streak, 0)
})

test('exam workload changes with target and date, credits practice and never repeats today’s questions', () => {
  const questions = Array.from({ length: 10 }, (_, i) => question(String(i)))
  const history = [answer('0', 3, true), answer('1', 3, false), answer('2', 2, false), answer('3', 1, true)]
  const plan = { topicId: 'a', date: dayISO(today + 2), target: 100 }
  const topic = summary(questions, history).topics.get('a')
  const start = dailyPlan(topic, plan, today)
  assert.deepEqual(start.ids, ['1', '4', '5', '6'])
  assert.equal(start.goal, 4)
  assert.equal(dailyPlan(topic, { ...plan, target: 50 }, today).retryGoal, 0)
  const after = summary(questions, [...history, answer('2', 0, true), answer('6', 0, false)]).topics.get('a')
  const progress = dailyPlan(after, plan, today)
  assert.equal(progress.done, 2)
  assert.equal(progress.goal, 4)
  assert.deepEqual(progress.ids, ['4','5'])
  const urgent = dailyPlan(after, { ...plan, date: dayISO(today) }, today)
  assert.equal(urgent.daysLeft, 0)
  assert.equal(urgent.ids.length, 6)
  assert.equal(dailyPlan(after, { ...plan, date: dayISO(today - 1) }, today).daysLeft, -1)
})

test('large topics and a fresh account need no previous attempts', () => {
  const questions = Array.from({ length: 1201 }, (_, i) => question(String(i)))
  const data = summary(questions, [])
  const topic = data.topics.get('a')
  assert.equal(data.dueCount, 0)
  assert.equal(data.streak, 0)
  assert.equal(topic.studied, 0)
  assert.equal(dailyPlan(topic, { date: dayISO(today + 8), target: 85 }, today).newGoal, 151)
})

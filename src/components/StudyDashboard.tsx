import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadStudy } from '../db/study'
import { encodeQuizSettings } from '../lib/quizSettings'
import { readSetting, writeSetting } from '../lib/settings'
import { dailyPlan, dayISO, studyDay, type ExamPlan } from '../lib/study'
import { useI18n } from '../lib/useI18n'
import type { Topic } from '../types/quiz'
import '../styles/study-dashboard.css'

type Summary = Awaited<ReturnType<typeof loadStudy>>
type Editor = 'goal' | 'exam'
const batchSize = 25
const paths = {
  flame: 'M12 22a8 8 0 0 0 8-8c0-3-1.5-6-4-8 .5 3-1 4-2 4 0-3-1-6-5-8 1 6-5 7-5 12a8 8 0 0 0 8 8Zm0 0c-4-2-3-5 0-8 3 3 4 6 0 8Z',
  repeat: 'M3 11a9 9 0 1 1 2 7M3 4v7h7m2-4v5l3 2',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 3v4m10-4v4M3 10h18m-12 5 2 2 4-4',
  edit: 'm4 16 13-13 4 4-13 13-5 1 1-5Zm10-10 4 4',
  trophy: 'M7 3h10v6a5 5 0 0 1-10 0ZM7 5H3v2q0 5 5 5m9-7h4v2q0 5-5 5m-4 2v7m-5 0h10',
  down: 'm6 9 6 6 6-6',
  close: 'M6 6l12 12M6 18 18 6',
  goal: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8m-3 3V3m0 4h4'
}

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg className="study-icon" viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={paths[name]} />
  </svg>
}

function useDayLabel() {
  const { lang } = useI18n()
  const format = useMemo(() => new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', timeZone: 'UTC' }), [lang])
  return (day: number) => format.format(new Date(dayISO(day)))
}

function StudyActivity({ summary, topics, today }: { summary: Summary; topics: Topic[]; today: number }) {
  const { t } = useI18n()
  const label = useDayLabel()
  const [selected, select] = useState(today)
  const monday = today - ((today + 3) % 7) - 11 * 7
  const describe = (day: number) => t('studyQuestionsDay', { date: label(day), n: summary.activity.get(day) ?? 0 })
  const awards = [[1, 'studyFirst'], [10, 'studyTen'], [50, 'studyFifty']] as const
  return <div className="study-details" id="study-activity">
    <section>
      <h3>{t('studyCalendar')}</h3>
      <div className="study-calendar">
        {Array.from({ length: today - monday + 1 }, (_, index) => {
          const day = monday + index
          const n = summary.activity.get(day) ?? 0
          return <button type="button" key={day} title={describe(day)} aria-label={describe(day)} tabIndex={selected === day ? 0 : -1}
            onKeyDown={event => {
              const offset = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 }[event.key]
              if (!offset) return
              event.preventDefault()
              const next = day + offset
              if (next < monday || next > today) return
              select(next)
              event.currentTarget.parentElement?.querySelectorAll('button')[next - monday]?.focus()
            }}
            aria-pressed={selected === day} data-level={n >= 50 ? 4 : n >= 25 ? 3 : n >= 10 ? 2 : n ? 1 : 0}
            onClick={() => select(day)} />
        })}
      </div>
      <small aria-live="polite">{describe(selected)}</small>
    </section>
    <section>
      <h3>{t('studyAwards', { n: summary.finished })}</h3>
      <div className="study-awards">{awards.map(([n, key]) =>
        <div key={n} data-earned={summary.finished >= n}>
          <Icon name="trophy" />
          <div><strong>{t(key)}</strong><small>{summary.finished >= n ? t('studyEarned') : summary.finished + ' / ' + n}</small></div>
        </div>)}</div>
    </section>
    <section>
      <h3>{t('studyReadiness')}</h3>
      <small>{t('studyReadinessInfo')}</small>
      <div className="study-breakdown">{topics.map(topic => {
        const stats = summary.topics.get(topic.id)
        if (!stats) return null
        return <div key={topic.id}>
          <div className="study-row"><span>{topic.name}</span><b>{stats.readiness}%</b></div>
          <progress aria-label={topic.name} max={stats.items.length} value={stats.correct} />
        </div>
      })}</div>
    </section>
  </div>
}

interface EditorProps {
  editor: Editor
  goal: number
  plan: ExamPlan | null
  today: number
  topics: Topic[]
  onClose: () => void
  onGoal: (goal: number) => void
  onPlan: (plan: ExamPlan | null) => void
}

function StudyEditor({ editor, goal, plan, today, topics, onClose, onGoal, onPlan }: EditorProps) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    if (editor === 'goal') onGoal(Number(fields.get('goal')))
    else onPlan({ topicId: String(fields.get('topic')), date: String(fields.get('examDate')), target: Number(fields.get('target')) })
    onClose()
  }
  return <dialog className="study-editor" ref={ref} aria-labelledby="study-editor-title" onCancel={onClose}
    onClick={event => { if (event.target === event.currentTarget) onClose() }}>
    <form onSubmit={submit}>
      <div className="study-row"><h2 id="study-editor-title">{t(editor === 'goal' ? 'studyGoal' : 'studyPlan')}</h2>
        <button className="study-quiet" type="button" aria-label={t('close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      {editor === 'goal' ? <>
        <small>{t('studyGoalInfo')}</small>
        <label>{t('studyGoalLabel')}<input required name="goal" type="number" inputMode="numeric" min={1} max={1000} defaultValue={goal} /></label>
      </> : <>
        <label>{t('studyTopic')}<select required name="topic" defaultValue={plan?.topicId}>
          {topics.map(topic => <option key={topic.id} value={topic.id}>{topic.name}</option>)}
        </select></label>
        <label>{t('studyExamDate')}<input required type="date" name="examDate" min={dayISO(today)}
          defaultValue={plan && plan.date >= dayISO(today) ? plan.date : dayISO(today + 14)} /></label>
        <label>{t('studyTarget')}<input required type="number" name="target" inputMode="numeric" min={1} max={100} defaultValue={plan?.target ?? 85} /></label>
      </>}
      <small>{t('studyLocal')}</small>
      <div className="study-row">
        {editor === 'exam' && plan
          ? <button className="study-quiet study-remove" type="button" onClick={() => { onPlan(null); onClose() }}>{t('studyRemove')}</button>
          : <button className="study-quiet" type="button" onClick={onClose}>{t('cancel')}</button>}
        <button className="btn primary" type="submit">{t('save')}</button>
      </div>
    </form>
  </dialog>
}

function ReviewCard({ topics, summary, start }: { topics: Topic[]; summary: Summary; start: (topic: string, ids: string[]) => void }) {
  const { t } = useI18n()
  const label = useDayLabel()
  const [chosen, choose] = useState('')
  const available = topics.filter(topic => summary.topics.get(topic.id)?.due.length)
  const topic = available.find(item => item.id === chosen) ?? available[0]
  const ids = topic ? summary.topics.get(topic.id)!.due.slice(0, batchSize) : []
  return <section className="study-tile study-review">
    <h3><Icon name="repeat" />{t('studyReview')}</h3>
    {topic ? <>
      <strong>{t('studyDue', { n: summary.dueCount })}</strong>
      {available.length > 1
        ? <select aria-label={t('studyTopic')} value={topic.id} onChange={event => choose(event.target.value)}>
          {available.map(item => <option key={item.id} value={item.id}>{item.name} · {summary.topics.get(item.id)!.due.length}</option>)}
        </select> : <small>{topic.name}</small>}
    </> : Number.isFinite(summary.nextDay) ? <>
      <strong>{t('studyCaughtUp')}</strong>
      <small>{t('studyNextDashboard', { date: label(summary.nextDay) })}</small>
    </> : <small>{t('studyReviewHint')}</small>}
    <details className="study-intervals">
      <summary>{t('studyHow')}</summary>
      <small>{t('studyIntervals')}</small>
    </details>
    {topic && <button className="btn primary" onClick={() => start(topic.id, ids)}>{t('studyStartReview', { n: ids.length })}</button>}
  </section>
}

interface Props { owner: string; topics: Topic[]; now: number }

export default function StudyDashboard({ owner, topics, now }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const today = studyDay(now)
  const dateLabel = useDayLabel()
  const key = 'study:' + owner
  const [goal, setGoal] = useState(() => {
    const n = readSetting(key + ':goal', 25)
    return Number.isInteger(n) && n >= 1 && n <= 1000 ? Number(n) : 25
  })
  const [saved, setSaved] = useState(() => readSetting<ExamPlan | null>(key + ':plan', null))
  const [editor, setEditor] = useState<Editor | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const topicKey = JSON.stringify(topics.map(topic => [topic.id, topic.question_count]))
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setFailed(false)
    void loadStudy(owner, topicKey, today, signal).then(data => {
      if (!signal.aborted) setSummary(data)
    }).catch(() => { if (!signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [owner, topicKey, today, retry])

  const activeTopics = topics.filter(topic => summary?.topics.has(topic.id))
  const topic = activeTopics.find(item => item.id === saved?.topicId)
  const plan = saved && topic && Number.isFinite(Date.parse(saved.date)) && Number.isInteger(saved.target)
    && saved.target >= 1 && saved.target <= 100 ? saved : null
  const stats = plan && summary?.topics.get(plan.topicId)
  const schedule = useMemo(() => plan && stats && dailyPlan(stats, plan, today), [plan, stats, today])
  const start = (source: 'review' | 'plan', topicId: string, ids: string[]) => {
    const studyIds = ids.slice(0, batchSize)
    const query = encodeQuizSettings({ questionCount: studyIds.length, shuffle: true, timerEnabled: false, instantCheck: true, timeLimitMinutes: 30 })
    navigate('/quiz/' + encodeURIComponent(topicId) + '/all/learning?' + query + '&study=' + source, { state: { studyIds } })
  }

  if (failed) return <div className="card study-row" role="alert">{t('studyLoadError')}
    <button className="btn" onClick={() => setRetry(value => value + 1)}>{t('studyRetry')}</button></div>
  if (!summary) return <div className="study-loading" role="status">{t('loading')}</div>
  if (!activeTopics.length) return null
  const answered = summary.activity.get(today) ?? 0
  return <section className="card study-board" aria-label={t('studyGoal')}>
    <div className="study-toolbar">
      <button type="button" className="study-goal study-quiet" onClick={() => setEditor('goal')} title={t('studyEditGoal')}>
        <svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true">
          <circle cx="22" cy="22" r="18" />
          <circle cx="22" cy="22" r="18" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - Math.min(100, answered / goal * 100)} />
        </svg>
        <Icon name="goal" />
        <span><small>{t(answered >= goal ? 'studyGoalMet' : 'studyGoal')}</small><b>{answered} / {goal}</b></span>
        <Icon name="edit" />
      </button>
      <div className="study-streak"><Icon name="flame" /><span><small>{t('studyStreak')}</small><b>{summary.streak}</b></span></div>
      <button className="study-quiet study-more" type="button" aria-expanded={expanded} aria-controls="study-activity" onClick={() => setExpanded(!expanded)}>
        <Icon name="trophy" />{t('studyActivity')}<Icon name="down" />
      </button>
    </div>
    {expanded && <StudyActivity key={today} summary={summary} topics={activeTopics} today={today} />}
    <div className="study-tiles">
      <ReviewCard topics={activeTopics} summary={summary} start={(id, ids) => start('review', id, ids)} />
      <section className="study-tile study-plan">
        <div className="study-row">
          <h3><Icon name="calendar" />{t('studyPlan')}</h3>
          {plan && <button type="button" className="study-quiet" aria-label={t('studyEdit')} title={t('studyEdit')} onClick={() => setEditor('exam')}><Icon name="edit" /></button>}
        </div>
        {plan && topic && stats && schedule ? <>
          <strong>{topic.name}</strong>
          <b>{dateLabel(Date.parse(plan.date) / 86400000)} · {schedule.daysLeft < 0 ? t('studyExpired')
            : schedule.daysLeft === 0 ? t('studyExamToday') : t('studyDeadline', { n: schedule.daysLeft })}</b>
          <small>{t('studyProgressDashboard', { seen: stats.studied, total: stats.items.length, pct: stats.readiness, target: plan.target })}</small>
          <progress max={stats.items.length} value={stats.correct} aria-label={t('studyReadiness')} />
          {schedule.daysLeft >= 0 && (schedule.ids.length ? <>
            <b>{t('studyPlanToday', { done: schedule.done, goal: schedule.goal })}</b>
            <small>{t('studyBreakdown', { new: schedule.newGoal, retry: schedule.retryGoal })}</small>
            <button className="btn primary" onClick={() => start('plan', topic.id, schedule.ids)}>{t('studyStartPlan', { n: Math.min(batchSize, schedule.ids.length) })}</button>
          </> : <b>{t('studyDone')}</b>)}
        </> : <>
          <small>{t('studyPlanInfo')}</small>
          <button className="btn" type="button" onClick={() => setEditor('exam')}>{t('studyCreate')}</button>
        </>}
      </section>
    </div>
    {editor && <StudyEditor editor={editor} topics={activeTopics} plan={plan} goal={goal} today={today}
      onGoal={value => { setGoal(value); writeSetting(key + ':goal', value) }}
      onPlan={value => { setSaved(value); writeSetting(key + ':plan', value) }}
      onClose={() => setEditor(null)} />}
  </section>
}

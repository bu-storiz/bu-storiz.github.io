import { Icon } from './Icon'
import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '../lib/useI18n'
import { supabase } from '../lib/supabase'
import { getTopics } from '../db/topics'
import type { Topic } from '../types/quiz'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { formatPercent } from '../lib/safe'

interface AttemptRow {
  id: string
  topic_id: string
  started_at: number
  finished_at: number | null
  correct: number
  total: number
  mode: string
}
interface TopicSummary {
  topicId: string
  attempts: number
  correct: number
  total: number
}

export default function StatsPanel() {
  const { t, lang } = useI18n()
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [topics, setTopics] = useState<Topic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    const load = async () => {
      if (!supabase) throw new Error('Supabase is not configured')
      const [attemptResult, topicRows] = await Promise.all([
        supabase.from('attempts').select('id,topic_id,started_at,finished_at,correct,total,mode').eq('status','finished').order('started_at',{ascending:false}).limit(100),
        getTopics()
      ])
      if (attemptResult.error) throw attemptResult.error
      if (!active) return
      setAttempts((attemptResult.data ?? []) as AttemptRow[])
      setTopics(topicRows)
    }
    void load().catch(cause => {
      if (active) setError(friendly(cause, currentLanguage()))
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [reload])

  const topicNames = useMemo(() => new Map(topics.map(topic => [topic.id, topic.name])), [topics])
  const byTopic = useMemo(() => {
    const grouped = new Map<string, TopicSummary>()
    for (const attempt of attempts) {
      const item = grouped.get(attempt.topic_id) ?? { topicId: attempt.topic_id, attempts: 0, correct: 0, total: 0 }
      item.attempts += 1
      item.correct += attempt.correct
      item.total += attempt.total
      grouped.set(attempt.topic_id, item)
    }
    return [...grouped.values()].sort((left, right) => right.attempts - left.attempts)
  }, [attempts])
  const totalCorrect = attempts.reduce((sum, attempt) => sum + attempt.correct, 0)
  const totalQuestions = attempts.reduce((sum, attempt) => sum + attempt.total, 0)
  const trend = attempts.slice(0, 12).reverse()
  const points = trend.map((attempt, index) => {
    const x = trend.length <= 1 ? 50 : 4 + index / (trend.length - 1) * 92
    const accuracy = attempt.total > 0 ? attempt.correct / attempt.total : 0
    const y = 92 - accuracy * 78
    return x + ',' + y
  }).join(' ')
  const locale = lang === 'ru' ? 'ru-RU' : lang === 'ro' ? 'ro-RO' : 'en-US'

  return <div className="statistics-page">
    <header className="statistics-heading"><div><h1>{t('statisticsTitle')}</h1><p className="muted">{t('statsSubtitle')}</p></div></header>
    {error && <div className="alert error" role="alert">{error}<button className="btn" onClick={() => setReload(value => value + 1)}>{t('reload')}</button></div>}
    {loading ? <div className="card stats-loading">{t('loading')}</div> : <>
      <section className="stats-summary-grid">
        <article className="card stats-summary-card"><span className="stats-summary-icon"><Icon name="clock" /></span><small>{t('statsFinishedLabel')}</small><strong>{attempts.length}</strong><span className="muted">{t('statsRecentLimit')}</span></article>
        <article className="card stats-summary-card"><span className="stats-summary-icon"><Icon name="check" /></span><small>{t('statsQuestionsLabel')}</small><strong>{formatPercent(totalCorrect,totalQuestions)}</strong><span className="muted">{t('correctTotal',{correct:totalCorrect,percent:formatPercent(totalCorrect,totalQuestions)})}</span></article>
        <article className="card stats-summary-card"><span className="stats-summary-icon"><Icon name="folder" /></span><small>{t('topics')}</small><strong>{byTopic.length}</strong><span className="muted">{t('statsActiveTopics')}</span></article>
      </section>
      <section className="card stats-trend-card"><div className="stats-section-heading"><div><h2>{t('accuracyTrend')}</h2><p className="muted">{t('accuracyTrendDescription')}</p></div><span className="pill">{trend.length}</span></div>
        {trend.length > 0 ? <div className="stats-chart-wrap"><svg className="stats-line-chart" viewBox="0 0 100 100" role="img" aria-label={t('accuracyTrend')}>
          <line x1="4" y1="14" x2="96" y2="14"/><line x1="4" y1="53" x2="96" y2="53"/><line x1="4" y1="92" x2="96" y2="92"/>
          <polyline points={points}/>{trend.map((attempt,index)=>{const x=trend.length<=1?50:4+index/(trend.length-1)*92;const y=92-(attempt.total>0?attempt.correct/attempt.total:0)*78;return <circle key={attempt.id} cx={x} cy={y} r="1.7"><title>{formatPercent(attempt.correct,attempt.total)}</title></circle>})}
        </svg><div className="stats-chart-labels"><span>{t('statsOldest')}</span><span>{t('statsNewest')}</span></div></div> : <div className="stats-empty-inline">{t('noHistory')}</div>}
      </section>
      <section className="stats-topic-section"><div className="stats-section-heading"><div><h2>{t('byTopic')}</h2><p className="muted">{t('statsTopicDescription')}</p></div></div>
        {byTopic.length ? <div className="stats-topic-grid">{byTopic.map(item=>{const accuracy=item.total>0?Math.round(item.correct/item.total*100):0;return <article className="card stats-topic-card" key={item.topicId}>
          <div className="stats-topic-heading"><strong>{topicNames.get(item.topicId)??t('theme')}</strong><span className="stats-topic-percent">{accuracy}%</span></div>
          <div className="stats-topic-track"><span style={{width:accuracy+'%'}}/></div>
          <div className="stats-topic-meta"><span>{t('statsAttempts',{n:item.attempts})}</span><span>{t('topicAnswers',{answered:item.total,mistakes:item.total-item.correct})}</span></div>
        </article>})}</div> : <div className="card muted">{t('noHistory')}</div>}
      </section>
      <section className="stats-history-section"><div className="stats-section-heading"><div><h2>{t('recentTests')}</h2><p className="muted">{t('statsRecentLimit')}</p></div></div>
        {attempts.length ? <div className="stats-history-list">{attempts.slice(0,10).map(attempt=><article className="card stats-history-item" key={attempt.id}>
          <span className="stats-history-mark"><Icon name={attempt.mode==='exam'?'clock':'check'}/></span><div className="stats-history-main"><strong>{topicNames.get(attempt.topic_id)??t('theme')}</strong><small className="muted">{new Date(attempt.finished_at??attempt.started_at).toLocaleString(locale)}</small></div><span className="pill">{formatPercent(attempt.correct,attempt.total)}</span>
        </article>)}</div> : <div className="card muted">{t('noHistory')}</div>}
      </section>
    </>}
  </div>
}

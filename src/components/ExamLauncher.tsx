import { Icon } from './Icon'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { QuestionIndexRow } from '../db/topics'
import { chooseExamIds } from '../db/exam'
import { useI18n } from '../lib/useI18n'
import { readSetting, writeSetting } from '../lib/settings'
import { encodeQuizSettings, readQuizSettings, writeQuizSettings } from '../lib/quizSettings'
import QuizSettingsFields from './QuizSettingsFields'
import '../styles/exam-launcher.css'

interface Props {
  topicId: string
  chapters: { id: string; name: string }[]
  counts: ReadonlyMap<string, { count: number }>
  questions: QuestionIndexRow[]
}

export default function ExamLauncher({ topicId, chapters, counts, questions }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const storageKey = `exam-quizzes:${topicId}`
  const [settings, setSettings] = useState(() => readQuizSettings('exam'))
  const [selected, setSelected] = useState(() => {
    const saved = readSetting<unknown>(storageKey, null)
    return new Set<string>(Array.isArray(saved) ? saved.filter(id => counts.has(id)) : [])
  })
  const [custom, setCustom] = useState(selected.size > 0)
  const [expanded, setExpanded] = useState(false)
  const [pickerOpened, setPickerOpened] = useState(false)
  const [search, setSearch] = useState('')

  const quizzes = useMemo(() => chapters.map(({ id, name }, index) => ({
    id, name, number: index + 1, count: counts.get(id)?.count ?? 0
  })), [chapters, counts])
  const chosen = quizzes.filter(quiz => quiz.count && selected.has(quiz.id))
  const available = custom ? chosen.reduce((sum, item) => sum + item.count, 0) : questions.length
  const count = Math.min(settings.questionCount, available)
  const query = search.trim().toLocaleLowerCase()
  const matches = query ? quizzes.filter(quiz =>
    quiz.name.toLocaleLowerCase().includes(query) || String(quiz.number) === query
  ) : quizzes
  const enabled = matches.filter(quiz => quiz.count > 0)
  const allChecked = enabled.length > 0 && enabled.every(quiz => selected.has(quiz.id))

  function changeSelection(ids: string[], checked: boolean) {
    setSelected(previous => {
      const next = new Set(previous)
      for (const id of ids) {
        if (checked) next.add(id)
        else next.delete(id)
      }
      return next
    })
  }

  function startExam() {
    if (!count) return
    const chapterIds = custom ? chosen.map(quiz => quiz.id) : null
    const params = new URLSearchParams(encodeQuizSettings({ ...settings, questionCount: count }))
    for (const id of chapterIds ?? []) params.append('quiz', id)
    writeSetting(storageKey, chapterIds)
    const examIds = custom || settings.shuffle ? chooseExamIds(questions, chapterIds, settings) : undefined
    navigate(`/quiz/${encodeURIComponent(topicId)}/all/exam?${params}`, { state: { examIds } })
  }

  const selectionLabel = t('examSelected', { n: chosen.length })
  return <section className="exam-launch-card card">
    <div className="exam-launch-copy">
      <span className="exam-launch-icon" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 0v4m6 2 2-2m-8 8 3-4"/>
        </svg>
      </span>
      <div>
        <p className="guest-home-eyebrow">{t('examModeTitle')}</p>
        <h2>{t('examModeDescription')}</h2>
        <p className="muted exam-overview">
          <span>{custom ? selectionLabel : t('allTopic')}</span>
          <span>{t('examCount', { n: count })}</span>
          <span>{settings.timeLimitMinutes} {t('minutesUnit')}</span>
        </p>
      </div>
    </div>
    <button className="quiz-settings-disclosure" type="button" aria-expanded={expanded} aria-controls="exam-options" onClick={() => {
      if (custom) setPickerOpened(true)
      setExpanded(value => !value)
    }}>
      <span>{t('examSettingsTitle')}</span><span className={expanded ? 'quiz-settings-chevron expanded' : 'quiz-settings-chevron'} aria-hidden="true"><Icon name="down" /></span>
    </button>
    <div id="exam-options" className={`quiz-settings-panel ${expanded ? 'expanded' : ''}`} aria-hidden={!expanded}>
      <div className="quiz-settings-panel-inner">
        <div className="exam-source">
          <div className="exam-source-header">
            <div>
              <strong>{t('examSource')}</strong>
              <small aria-live="polite">{custom && selectionLabel + ' · '}{t('examAvailable', { n: available })}</small>
            </div>
            <div className="exam-source-switch" role="group" aria-label={t('examSource')}>
              <button type="button" disabled={!expanded} aria-pressed={!custom} onClick={() => { setCustom(false); setSearch('') }}>{t('allTopic')}</button>
              <button type="button" disabled={!expanded} aria-pressed={custom} onClick={() => { setCustom(true); setPickerOpened(true) }}>{t('examChoose')}</button>
            </div>
          </div>
          <div className={`quiz-settings-panel ${custom ? 'expanded' : ''}`} aria-hidden={!custom}>
            <div className="quiz-settings-panel-inner">
              <div className="exam-source-toolbar">
                {quizzes.length > 6 && <label className="exam-source-search">
                  <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>
                  </svg>
                  <input type="search" disabled={!expanded || !custom} placeholder={t('examSearch')} aria-label={t('examSearch')}
                    value={search} onChange={event => setSearch(event.target.value)} />
                </label>}
                <button type="button" disabled={!expanded || !custom || !enabled.length}
                  onClick={() => changeSelection(enabled.map(quiz => quiz.id), !allChecked)}>
                  {query ? t(allChecked ? 'examClearMatches' : 'examSelectMatches') : t(allChecked ? 'examClear' : 'examSelectAll')}
                </button>
              </div>
              <div className="exam-choices" role="group" aria-label={t('examChoose')}>
                {!matches.length && <p className="muted">{t('examNoMatches')}</p>}
                {pickerOpened && matches.map(quiz => <label key={quiz.id} className={`exam-choice${quiz.count ? '' : ' is-empty'}`}>
                  <input type="checkbox" disabled={!expanded || !custom || !quiz.count}
                    checked={quiz.count > 0 && selected.has(quiz.id)}
                    onChange={event => changeSelection([quiz.id], event.target.checked)}/>
                  <span className="exam-choice-name">{quiz.name}</span>
                  <span className="exam-choice-count" aria-label={t('examAvailable', { n: quiz.count })}>{quiz.count}</span>
                </label>)}
              </div>
            </div>
          </div>
        </div>
        <QuizSettingsFields kind="exam" value={settings} onChange={value => { setSettings(value); writeQuizSettings('exam', value) }}
          questionMax={available} t={t} disabled={!expanded}/>
      </div>
    </div>
    {custom && !count && <p className="exam-empty-hint" role="status">{t('examPickOne')}</p>}
    <button className="btn primary exam-start-button" type="button" disabled={!count} onClick={startExam}>{t('examStart')} →</button>
  </section>
}

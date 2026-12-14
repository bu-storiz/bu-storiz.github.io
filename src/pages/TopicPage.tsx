import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ConfirmDeleteTopic from '../components/ConfirmDeleteTopic'
import EmptyState from '../components/EmptyState'
import { getChapters, getTopic, getTopicQuestions, deleteTopic, removeChapter } from '../db/topics'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../lib/useI18n'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { getStudyProgress } from '../lib/studyProgress'
import { encodeQuizSettings, readQuizSettings, writeQuizSettings, type QuizSettings, type QuizSettingsKind } from '../lib/quizSettings'
import { supabase } from '../lib/supabase'
import { isRecord } from '../lib/safe'
import type { Question, QuizMode, Topic } from '../types/quiz'
import type { ru } from '../lib/locales/ru'

interface Chapter { id: string; name: string; ord: number; question_count: number }
type TranslationKey = keyof typeof ru

const modeOptions: Array<{ mode: QuizMode; title: TranslationKey; description: TranslationKey }> = [
  { mode: 'learning', title: 'modeLearning', description: 'modeLearningDescription' },
  { mode: 'difficult', title: 'markedQuestions', description: 'markedQuestionsDescription' },
  { mode: 'mistakes', title: 'modeMistakes', description: 'modeMistakesDescription' }
]

function QuizSettingsFields({ kind, value, onChange, questionMax, t, disabled = false }: {
  kind: QuizSettingsKind
  value: QuizSettings
  onChange: (next: QuizSettings) => void
  questionMax: number
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
  disabled?: boolean
}) {
  const update = (part: Partial<QuizSettings>) => onChange({ ...value, ...part })
  const visibleQuestionCount = Math.min(value.questionCount, Math.max(questionMax, 1))
  return <div className="quiz-settings-fields">
    <label className="field quiz-count-setting">{t('quizQuestionCount')}<input disabled={disabled} type="number" min={1} max={Math.max(questionMax, 1)} value={visibleQuestionCount} onChange={event => update({ questionCount: Math.max(1, Math.min(questionMax || 1000, Number(event.target.value) || 1)) })}/></label>
    {kind === 'exam' && <label className="field quiz-count-setting">{t('timeLimit')}<input disabled={disabled} type="number" min={1} max={240} value={value.timeLimitMinutes} onChange={event => update({ timeLimitMinutes: Math.max(1, Math.min(240, Number(event.target.value) || 1)) })}/></label>}
    <label className="quiz-preference"><span><strong>{t('shuffleQuestions')}</strong><small>{t('shuffleQuizzesHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.shuffle} onChange={event => update({ shuffle: event.target.checked })}/></label>
    {kind === 'practice' && <label className="quiz-preference"><span><strong>{t('timerEnabled')}</strong><small>{t('timerEnabledHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.timerEnabled} onChange={event => update({ timerEnabled: event.target.checked })}/></label>}
    <label className="quiz-preference"><span><strong>{t('instantCheck')}</strong><small>{t('instantCheckHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.instantCheck} onChange={event => update({ instantCheck: event.target.checked })}/></label>
  </div>
}

function PracticeModeDialog({ chapterName, questionCount, markedCount, mistakesCount, settings, onSettings, onClose, onStart, t }: {
  chapterName: string
  questionCount: number
  markedCount: number
  mistakesCount: number
  settings: QuizSettings
  onSettings: (next: QuizSettings) => void
  onClose: () => void
  onStart: (mode: QuizMode) => void
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
}) {
  const [expanded, setExpanded] = useState(false)
  const [closing, setClosing] = useState(false)
  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    window.setTimeout(onClose, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240)
  }, [closing, onClose])
  useEffect(() => {
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = oldOverflow }
  }, [])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [close])
  return createPortal(<div className={`quiz-launch-overlay ${closing ? 'is-closing' : ''}`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section className="quiz-launch-dialog card" role="dialog" aria-modal="true" aria-labelledby="quiz-launch-title">
      <button className="quiz-launch-close" type="button" aria-label={t('closeSettings')} onClick={close}>×</button>
      <span className="quiz-launch-eyebrow">{chapterName}</span>
      <h2 id="quiz-launch-title">{t('practiceModesTitle')}</h2>
      <div className="quiz-mode-options">{modeOptions.map(option => {
        const availableCount = option.mode === 'difficult' ? markedCount : option.mode === 'mistakes' ? mistakesCount : questionCount
        const unavailable = availableCount === 0
        return <button className={`card quiz-mode-option ${unavailable ? 'is-unavailable' : ''}`} key={option.mode} type="button" disabled={unavailable} aria-disabled={unavailable} onClick={() => onStart(option.mode)}>
          <strong>{t(option.title)}</strong><span>{t(option.description)}</span><small>{t('questions')}: {availableCount}</small><i aria-hidden="true">{unavailable ? '—' : '→'}</i>
        </button>
      })}</div>
      <button className="quiz-settings-disclosure" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>
        <span>{t('quizSettings')}</span><span className={expanded ? 'quiz-settings-chevron expanded' : 'quiz-settings-chevron'} aria-hidden="true">⌄</span>
      </button>
      <div className={`quiz-settings-panel ${expanded ? 'expanded' : ''}`} aria-hidden={!expanded}>
        <div className="quiz-settings-panel-inner"><QuizSettingsFields kind="practice" value={settings} onChange={onSettings} questionMax={questionCount} t={t} disabled={!expanded}/></div>
      </div>
      <p className="quiz-launch-count">{t('quizQuestionCount')}: {Math.min(settings.questionCount, questionCount)} / {questionCount}</p>
    </section>
  </div>, document.body)
}

export default function TopicPage() {
  const { id } = useParams()
  const { t } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [topic, setTopic] = useState<Topic | null>(null)
  const [questions, setQuestions] = useState<Question[]>([])
  const [mistakeIds, setMistakeIds] = useState<string[]>([])
  const [chapters, setChapters] = useState<Chapter[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null)
  const [practiceSettings, setPracticeSettings] = useState(() => readQuizSettings('practice'))
  const [examSettings, setExamSettings] = useState(() => readQuizSettings('exam'))
  const [examExpanded, setExamExpanded] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deletingChapter, setDeletingChapter] = useState('')
  const [chapterMessage, setChapterMessage] = useState('')
  const [studyCount, setStudyCount] = useState(0)
  const isGuest = user?.is_anonymous === true

  useEffect(() => {
    if (!id) { setLoading(false); return }
    let active = true
    setLoading(true)
    const mistakeRequest: Promise<string[]> = supabase
      ? Promise.resolve(supabase.rpc('my_mistake_ids')).then(({ data, error }) => {
        if (error) return []
        const rows: unknown = data
        return Array.isArray(rows) ? rows.flatMap(row => isRecord(row) && typeof row.question_id === 'string' ? [row.question_id] : []) : []
      }).catch(() => [])
      : Promise.resolve([])
    void Promise.all([getTopic(id), getTopicQuestions(id), getChapters(id), mistakeRequest])
      .then(([topicRow, questionRows, chapterRows, loadedMistakeIds]) => {
        if (!active) return
        setTopic(topicRow)
        setQuestions(questionRows)
        setChapters(chapterRows)
        setMistakeIds(loadedMistakeIds)
        setStudyCount(getStudyProgress(id, questionRows.map(question => question.id)).length)
      })
      .catch(cause => { if (active) setError(friendly(cause, currentLanguage())) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [id])

  const updateSettings = (kind: QuizSettingsKind, settings: QuizSettings) => {
    if (kind === 'practice') setPracticeSettings(settings)
    else setExamSettings(settings)
    writeQuizSettings(kind, settings)
  }

  const startQuiz = (mode: QuizMode) => {
    if (!topic || !selectedChapter) return
    const query = encodeQuizSettings(practiceSettings)
    navigate(`/quiz/${encodeURIComponent(topic.id)}/${encodeURIComponent(selectedChapter.id)}/${mode}?${query}`)
  }

  const startExam = () => {
    if (!topic) return
    const query = encodeQuizSettings(examSettings)
    navigate(`/quiz/${encodeURIComponent(topic.id)}/all/exam?${query}`)
  }

  if (loading) return <EmptyState>{t('loadingTopic')}</EmptyState>
  if (error) return <EmptyState>{error}</EmptyState>
  if (!topic) return <EmptyState>{t('studyNotFound')}</EmptyState>

  const difficultCount = questions.filter(question => question.isDifficult).length
  return <>
    <Link to="/">← {t('toTopics')}</Link>
    <header className="topic-page-heading"><div><h1>{topic.name}</h1><p>{t('topicSummary', { chapters: chapters.length, questions: questions.length })} · 🔥 {difficultCount}</p></div></header>
    <Link className="study-entry card" to={`/study/${encodeURIComponent(topic.id)}`}><span className="study-entry-icon" aria-hidden="true">▤</span><span className="study-entry-copy"><strong>{t('studyDocument')}</strong><small>{t('studyProgress', { studied: studyCount, total: questions.length })}</small></span><span className="study-entry-arrow" aria-hidden="true">→</span></Link>

    <section className="topic-quiz-list" aria-labelledby="topic-quiz-list-title">
      <div className="home-section-heading"><h2 id="topic-quiz-list-title">{t('chooseChapter')}</h2><span className="pill">{chapters.length}</span></div>
      {chapters.length === 0 ? <EmptyState>{t('noModeQuestions')}</EmptyState> : <div className="chapter-grid">{chapters.map(chapter => {
        const chapterQuestions = questions.filter(question => question.chapterId === chapter.id)
        return <article className="card chapter-choice" key={chapter.id}>
          <button type="button" className="chapter-select" onClick={() => setSelectedChapter(chapter)}>
            <strong>{chapter.name}</strong><span>{t('questions')}: {chapterQuestions.length}</span><span>🔥 {chapterQuestions.filter(question => question.isDifficult).length}</span>
          </button>
          <div className="row chapter-actions">
            <Link className="chapter-icon-button edit" title="Редактировать раздел" aria-label="Редактировать раздел" to={`/topic/${encodeURIComponent(topic.id)}/chapter/${encodeURIComponent(chapter.id)}/edit`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.1 2.1 0 0 0-3-3L4 16.5Z"/><path d="m14.8 6.7 2.9 2.9"/></svg></Link>
            {!isGuest && <button type="button" className="chapter-icon-button delete" title={t('deleteTopic')} aria-label={t('deleteTopic')} onClick={() => setDeletingChapter(chapter.id)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg></button>}
          </div>
        </article>
      })}</div>}
    </section>

    <section className="exam-launch-card card">
      <div className="exam-launch-copy"><span className="exam-launch-icon" aria-hidden="true">◷</span><div><p className="guest-home-eyebrow">{t('examModeTitle')}</p><h2>{t('examModeDescription')}</h2><p className="muted">{Math.min(examSettings.questionCount, questions.length)} {t('questions').toLowerCase()} · {examSettings.timeLimitMinutes} {t('minutesUnit')}</p></div></div>
      <button className="quiz-settings-disclosure" type="button" aria-expanded={examExpanded} onClick={() => setExamExpanded(value => !value)}><span>{t('examSettingsTitle')}</span><span className={examExpanded ? 'quiz-settings-chevron expanded' : 'quiz-settings-chevron'} aria-hidden="true">⌄</span></button>
      <div className={`quiz-settings-panel ${examExpanded ? 'expanded' : ''}`} aria-hidden={!examExpanded}><div className="quiz-settings-panel-inner"><QuizSettingsFields kind="exam" value={examSettings} onChange={settings => updateSettings('exam', settings)} questionMax={questions.length} t={t} disabled={!examExpanded}/></div></div>
      <button className="btn primary exam-start-button" type="button" disabled={questions.length === 0} onClick={startExam}>{t('examModeTitle')} →</button>
    </section>

    {!isGuest && <button className="btn danger delete-topic-button" type="button" onClick={() => setConfirmDelete(true)}>{t('deleteTopic')}</button>}
    {selectedChapter && <PracticeModeDialog
      chapterName={selectedChapter.name}
      questionCount={questions.filter(question => question.chapterId === selectedChapter.id).length}
      markedCount={questions.filter(question => question.chapterId === selectedChapter.id && question.isDifficult).length}
      mistakesCount={questions.filter(question => question.chapterId === selectedChapter.id && mistakeIds.includes(question.id)).length}
      settings={practiceSettings}
      onSettings={settings => updateSettings('practice', settings)}
      onClose={() => setSelectedChapter(null)}
      onStart={startQuiz}
      t={t}
    />}
    {confirmDelete && <ConfirmDeleteTopic name={topic.name} description={t('deleteTopicWarning', { name: topic.name })} onCancel={() => setConfirmDelete(false)} onConfirm={() => { setConfirmDelete(false); void deleteTopic(topic.id).then(() => navigate('/')).catch(cause => setError(friendly(cause, currentLanguage()))) }}/>} 
    {deletingChapter && <ConfirmDeleteTopic title={t('deleteChapter')} description={t('deleteChapterWarning', { name: chapters.find(chapter => chapter.id === deletingChapter)?.name ?? '' })} name={chapters.find(chapter => chapter.id === deletingChapter)?.name ?? ''} onCancel={() => setDeletingChapter('')} onConfirm={() => {
      const chapterId = deletingChapter
      setDeletingChapter('')
      void removeChapter(chapterId, topic.id).then(async () => {
        const [nextChapters, nextQuestions] = await Promise.all([getChapters(topic.id), getTopicQuestions(topic.id)])
        setChapters(nextChapters)
        setQuestions(nextQuestions)
        setChapterMessage('')
      }).catch(cause => setChapterMessage(friendly(cause, currentLanguage())))
    }}/>} 
    {chapterMessage && <p className="alert error" role="alert">{chapterMessage}</p>}
  </>
}

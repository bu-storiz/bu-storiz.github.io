import type { QuizSettings, QuizSettingsKind } from '../lib/quizSettings'
import type { ru } from '../lib/locales/ru'

type TranslationKey = keyof typeof ru

export default function QuizSettingsFields({ kind, value, onChange, questionMax, t, disabled = false }: {
  kind: QuizSettingsKind
  value: QuizSettings
  onChange: (next: QuizSettings) => void
  questionMax: number
  t: (key: TranslationKey, values?: Record<string, string | number>) => string
  disabled?: boolean
}) {
  const update = (part: Partial<QuizSettings>) => onChange({ ...value, ...part })
  const maximum = Math.min(questionMax, 1000)
  const visibleQuestionCount = Math.min(value.questionCount, maximum)
  return <div className="quiz-settings-fields">
    <label className="field quiz-count-setting">{t('quizQuestionCount')}<input disabled={disabled || maximum === 0} type="number" inputMode="numeric" min={1} max={maximum || 1}
      value={visibleQuestionCount} onFocus={event => event.target.select()}
      onChange={event => update({ questionCount: Math.max(1, Math.min(maximum, Math.floor(Number(event.target.value)) || 1)) })}/></label>
    {kind === 'exam' && <label className="field quiz-count-setting">{t('timeLimit')}<input disabled={disabled} type="number" min={1} max={240} value={value.timeLimitMinutes} onChange={event => update({ timeLimitMinutes: Math.max(1, Math.min(240, Number(event.target.value) || 1)) })}/></label>}
    <label className="quiz-preference"><span><strong>{t('shuffleQuestions')}</strong><small>{t('shuffleQuizzesHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.shuffle} onChange={event => update({ shuffle: event.target.checked })}/></label>
    {kind === 'practice' && <label className="quiz-preference"><span><strong>{t('timerEnabled')}</strong><small>{t('timerEnabledHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.timerEnabled} onChange={event => update({ timerEnabled: event.target.checked })}/></label>}
    <label className="quiz-preference"><span><strong>{t('instantCheck')}</strong><small>{t('instantCheckHint')}</small></span><input disabled={disabled} type="checkbox" checked={value.instantCheck} onChange={event => update({ instantCheck: event.target.checked })}/></label>
  </div>
}

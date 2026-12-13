import { isRecord } from './safe'
import { readSetting, writeSetting } from './settings'

export type QuizSettingsKind = 'practice' | 'exam'

export interface QuizSettings {
  questionCount: number
  shuffle: boolean
  instantCheck: boolean
  timerEnabled: boolean
  timeLimitMinutes: number
}

const clampCount = (value: number): number => Math.min(1000, Math.max(1, Math.floor(value)))
const clampMinutes = (value: number): number => Math.min(240, Math.max(1, Math.floor(value)))

export function defaultQuizSettings(kind: QuizSettingsKind): QuizSettings {
  return {
    questionCount: kind === 'exam' ? 50 : 25,
    shuffle: readSetting<boolean>('shuffle-quizzes', true),
    instantCheck: kind === 'practice',
    timerEnabled: kind === 'exam',
    timeLimitMinutes: 30
  }
}

export function normalizeQuizSettings(value: unknown, kind: QuizSettingsKind): QuizSettings {
  const defaults = defaultQuizSettings(kind)
  if (!isRecord(value)) return defaults
  return {
    questionCount: typeof value.questionCount === 'number' && Number.isFinite(value.questionCount) ? clampCount(value.questionCount) : defaults.questionCount,
    shuffle: typeof value.shuffle === 'boolean' ? value.shuffle : defaults.shuffle,
    instantCheck: typeof value.instantCheck === 'boolean' ? value.instantCheck : defaults.instantCheck,
    timerEnabled: typeof value.timerEnabled === 'boolean' ? value.timerEnabled : defaults.timerEnabled,
    timeLimitMinutes: typeof value.timeLimitMinutes === 'number' && Number.isFinite(value.timeLimitMinutes) ? clampMinutes(value.timeLimitMinutes) : defaults.timeLimitMinutes
  }
}

export function readQuizSettings(kind: QuizSettingsKind): QuizSettings {
  return normalizeQuizSettings(readSetting<unknown>(`quiz-settings-${kind}`, null), kind)
}

export function writeQuizSettings(kind: QuizSettingsKind, settings: QuizSettings): void {
  writeSetting(`quiz-settings-${kind}`, normalizeQuizSettings(settings, kind))
}

export function readAttemptQuizSettings(attemptId: string, kind: QuizSettingsKind): QuizSettings {
  return normalizeQuizSettings(readSetting<unknown>(`attempt-settings:${attemptId}`, null), kind)
}

export function writeAttemptQuizSettings(attemptId: string, settings: QuizSettings): void {
  writeSetting(`attempt-settings:${attemptId}`, settings)
}

export function encodeQuizSettings(settings: QuizSettings): string {
  const query = new URLSearchParams({
    n: String(settings.questionCount),
    s: settings.shuffle ? '1' : '0',
    i: settings.instantCheck ? '1' : '0',
    t: settings.timerEnabled ? '1' : '0',
    m: String(settings.timeLimitMinutes)
  })
  return query.toString()
}

export function decodeQuizSettings(search: string, kind: QuizSettingsKind): QuizSettings {
  const params = new URLSearchParams(search)
  const count = Number(params.get('n'))
  const minutes = Number(params.get('m'))
  const defaults = defaultQuizSettings(kind)
  return normalizeQuizSettings({
    questionCount: Number.isFinite(count) && count > 0 ? count : defaults.questionCount,
    shuffle: params.get('s') === '1' ? true : params.get('s') === '0' ? false : defaults.shuffle,
    instantCheck: params.get('i') === '1' ? true : params.get('i') === '0' ? false : defaults.instantCheck,
    timerEnabled: params.get('t') === '1' ? true : params.get('t') === '0' ? false : defaults.timerEnabled,
    timeLimitMinutes: Number.isFinite(minutes) && minutes > 0 ? minutes : defaults.timeLimitMinutes
  }, kind)
}

export type QuizMode = 'learning' | 'exam' | 'difficult' | 'mistakes'
export interface Option { text: string; isCorrect: boolean }
export interface Question { id: string; sourceId?: string; order?: number; text: string; image?: string; options: Option[]; isMultiple: boolean; isDifficult: boolean; chapterId?: string }
export interface QuizChapter { id: string; name: string; questions: Question[] }
export interface NormalizedTopic { name: string; quizChapters: QuizChapter[] }
export interface Topic { id: string; name: string; chapter_count: number; question_count: number; created_at: number }
export interface Attempt { id: string; topic_id: string; chapter_id: string | null; mode: QuizMode; status: 'in_progress' | 'finished'; started_at: number; finished_at: number | null; question_ids: string[]; current_index: number; answers: Record<string, { selected: number[]; correct: boolean }>; total: number; correct: number }

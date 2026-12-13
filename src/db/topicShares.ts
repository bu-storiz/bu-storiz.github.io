import { rpc } from './api'
import { notifyChange } from '../lib/useLive'
import { isRecord, safeName } from '../lib/safe'

export interface TopicSharePreview {
  name: string
  chapterCount: number
  questionCount: number
}

export const isShareToken = (value: string): boolean => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

export async function createTopicShare(topicId: string): Promise<string> {
  const token = await rpc<unknown>('create_topic_share', { p_topic_id: topicId })
  if (typeof token !== 'string' || !isShareToken(token)) throw new Error('share_create_failed')
  return token
}

export async function getTopicSharePreview(token: string): Promise<TopicSharePreview> {
  if (!isShareToken(token)) throw new Error('share_not_found')
  const value = await rpc<unknown>('get_topic_share_preview', { p_token: token })
  if (!isRecord(value)) throw new Error('share_not_found')
  const chapterCount = Number(value.chapter_count)
  const questionCount = Number(value.question_count)
  return {
    name: safeName(value.name),
    chapterCount: Number.isFinite(chapterCount) ? chapterCount : 0,
    questionCount: Number.isFinite(questionCount) ? questionCount : 0
  }
}

export async function importTopicShare(token: string): Promise<string> {
  if (!isShareToken(token)) throw new Error('share_not_found')
  const topicId = await rpc<unknown>('import_shared_topic', { p_token: token })
  if (typeof topicId !== 'string' || !topicId.trim()) throw new Error('share_import_failed')
  notifyChange()
  return topicId
}

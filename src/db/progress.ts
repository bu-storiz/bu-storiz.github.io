import type { Attempt, Question, QuizMode } from '../types/quiz'; import { newId, shuffle as shuffleItems } from '../lib/safe'; import { isAnswerCorrect } from '../lib/progressMath'; import { supabase } from '../lib/supabase'
export function pickQuestionIds(questions:Question[],mode:QuizMode,limit:number,shuffle=false):Question[]{const selected=mode==='difficult'?questions.filter(q=>q.isDifficult):questions;return(shuffle?shuffleItems(selected):selected).slice(0,limit)}
export async function startAttempt(topicId:string,questions:Question[],mode:QuizMode,chapterId:string|null=null):Promise<Attempt>{const a:Attempt={id:newId(),topic_id:topicId,chapter_id:chapterId,mode,status:'in_progress',started_at:Date.now(),finished_at:null,question_ids:questions.map(q=>q.id),current_index:0,answers:{},total:0,correct:0};const{error}=await supabase?.from('attempts').insert(a)??{error:null};if(error)throw error;return a}
export async function saveAnswer(attempt:Attempt,q:Question,selected:number[]):Promise<Attempt>{const correct=isAnswerCorrect(q,selected);const answers={...attempt.answers,[q.id]:{selected,correct}};const next={...attempt,answers,total:Object.keys(answers).length,correct:Object.values(answers).filter(a=>a.correct).length};await rpc<void>('save_answer',{p_attempt:attempt.id,p_question:q.id,p_selected:selected,p_correct:correct,p_answered_at:Date.now()});return next}

import { rpc } from './api'
export async function getAttempt(id: string, signal?: AbortSignal): Promise<Attempt | null> {
  if (!supabase) return null
  const query = supabase.from('attempts').select('*').eq('id', id)
  if (signal) query.abortSignal(signal)
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  return data as Attempt | null
}

export type UnfinishedAttempt = Pick<Attempt, 'id' | 'topic_id' | 'chapter_id' | 'mode' | 'started_at' | 'current_index' | 'question_ids'>

export async function getUnfinishedAttempts(signal?: AbortSignal): Promise<UnfinishedAttempt[]> {
  if (!supabase) return []
  const query = supabase.from('attempts')
    .select('id,topic_id,chapter_id,mode,started_at,current_index,question_ids')
    .eq('status', 'in_progress').order('started_at', { ascending: false }).limit(3)
  if (signal) query.abortSignal(signal)
  const { data, error } = await query
  if (error) throw error
  return data ?? []
}

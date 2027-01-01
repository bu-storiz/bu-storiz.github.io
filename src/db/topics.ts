import{newId,safeName}from'../lib/safe';import{notifyChange}from'../lib/useLive';import{rpc}from'./api';import type{NormalizedTopic,Topic,Question}from'../types/quiz';import{supabase}from'../lib/supabase'
export async function saveNormalizedTopic(topic:NormalizedTopic):Promise<string>{const tid=newId();const chapters=topic.quizChapters.map((c,i)=>({id:`${tid}:c${i}`,name:safeName(c.name),ord:i,question_count:c.questions.length}));const questions=topic.quizChapters.flatMap((c,ci)=>c.questions.map((q,qi)=>({id:`${tid}:${q.id}`,chapter_id:`${tid}:c${ci}`,source_id:q.id,ord:qi,body:q.text,image:q.image??null,options:q.options,is_multiple:q.isMultiple,is_difficult:q.isDifficult})));await rpc('import_topic',{p_topic:{id:tid,name:safeName(topic.name),created_at:Date.now()},p_chapters:chapters,p_questions:questions});notifyChange();return tid}
export async function getTopics(signal?: AbortSignal): Promise<Topic[]> {
  if (!supabase) return []
  return collect(({ from, to, count }) => {
    const query = supabase!.from('topics').select('*', { count }).order('created_at').order('id').range(from, to)
    return signal ? query.abortSignal(signal) : query
  })
}

export async function countTopics() {
  if (!supabase) return 0
  const { count, error } = await supabase.from('topics').select('id', { count: 'exact', head: true })
  if (error) throw error
  return count ?? 0
}

export async function getTopic(id: string, signal?: AbortSignal): Promise<Topic | null> {
  if (!supabase) return null
  const query = supabase.from('topics').select('*').eq('id', id)
  if (signal) query.abortSignal(signal)
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  return data as Topic | null
}

export async function setQuestionDifficult(id:string,value:boolean){const{error}=await supabase?.from('questions').update({is_difficult:value}).eq('id',id)??{error:null};if(error)throw error;notifyChange()}export async function deleteTopic(id:string){const{error}=await supabase?.from('topics').delete().eq('id',id)??{error:null};if(error)throw error;notifyChange()}

export interface ChapterRow { id: string; topic_id: string; name: string; ord: number; question_count: number }
export interface QuestionIndexRow { id: string; chapter_id: string; is_difficult: boolean }

const pageSize = 800
interface PageRange { from: number; to: number; count?: 'exact' }
type PageRequest<T> = (range: PageRange) => PromiseLike<{ data: T[] | null; count: number | null; error: unknown }>

// Request the total once. Advance by the actual row count even if the server
// returns a shorter page than requested.
async function* pages<T>(request: PageRequest<T>, firstSize = pageSize) {
  let from = 0
  let total: number | null = null
  do {
    const size = from === 0 ? firstSize : pageSize
    const { data, count, error } = await request({ from, to: from + size - 1, count: from === 0 ? 'exact' : undefined })
    if (error) throw error
    if (from === 0) total = count
    if (!data?.length) return
    from += data.length
    yield { rows: data, total }
    if (total === null && data.length < size) return
  } while (total === null || from < total)
}

export async function collect<T>(request: PageRequest<T>): Promise<T[]> {
  const result: T[] = []
  for await (const page of pages(request)) result.push(...page.rows)
  return result
}

export function getChapters(topicId: string, signal?: AbortSignal): Promise<ChapterRow[]> {
  return collect(({ from, to, count }) => {
    const query = supabase!.from('chapters').select('id,topic_id,name,ord,question_count', { count })
      .eq('topic_id', topicId).order('ord').order('id').range(from, to)
    return signal ? query.abortSignal(signal) : query
  })
}

export function getTopicQuestionIndex(topicId: string, signal?: AbortSignal): Promise<QuestionIndexRow[]> {
  return collect(({ from, to, count }) => {
    const query = supabase!.from('questions').select('id,chapter_id,is_difficult', { count })
      .eq('topic_id', topicId).order('chapter_id').order('ord').order('id').range(from, to)
    return signal ? query.abortSignal(signal) : query
  })
}

interface QuestionRow {
  id: string
  body: string
  options: Question['options']
  is_multiple: boolean
  is_difficult: boolean
  source_id?: string
  chapter_id?: string
  ord?: number
  image?: string | null
}

const questionFields = 'id,body,options,is_multiple,is_difficult,chapter_id,source_id,ord,image'

function orderedQuestions(topicId: string, { from, to, count }: PageRange, study: boolean, chapterId?: string, markedOnly = false) {
  const questions = supabase!.from('questions')
  const query = study
    ? questions.select('id,body,options,is_multiple,is_difficult,chapters(ord)', { count })
    : chapterId
      ? questions.select(questionFields, { count })
      : questions.select(`${questionFields},chapters(ord)`, { count })
  query.eq('topic_id', topicId)
  if (markedOnly) query.eq('is_difficult', true)
  // A single chapter already has a fixed position, so it needs no join.
  if (chapterId) query.eq('chapter_id', chapterId)
  else query.order('chapters(ord)').order('chapter_id')
  return query.order('ord').order('id').range(from, to)
}

function toQuestion(row: QuestionRow): Question {
  return {
    id: row.id, text: row.body, options: Array.isArray(row.options) ? row.options : [],
    isMultiple: row.is_multiple, isDifficult: row.is_difficult, image: row.image ?? undefined,
    chapterId: row.chapter_id, sourceId: row.source_id, order: row.ord
  }
}

export async function getTopicQuestions(
  topicId: string, chapterId?: string | null,
  { signal, markedOnly, limit = Infinity }: { signal?: AbortSignal; markedOnly?: boolean; limit?: number } = {}
): Promise<Question[]> {
  const questions: Question[] = []
  const request: PageRequest<QuestionRow> = range => {
    const query = orderedQuestions(topicId, { ...range, to: Math.min(range.to, limit - 1) }, false, chapterId ?? undefined, markedOnly)
    return signal ? query.abortSignal(signal) : query
  }
  for await (const { rows } of pages(request)) {
    questions.push(...rows.map(toQuestion))
    if (questions.length >= limit) break
  }
  return questions
}

// PostgREST puts IN filters in the URL. Keep batches small and fetch at most two
// at a time, even when resuming an exam with hundreds of embedded images.
export function questionIdBatches(ids: string[]) {
  const batches: string[][] = []
  let batch: string[] = []
  let length = 0
  for (const id of new Set(ids)) {
    const size = encodeURIComponent(id).length + 5
    if (size + length > 5000 && batch.length) {
      batches.push(batch)
      batch = []
      length = 0
    }
    batch.push(id)
    length += size
  }
  if (batch.length) batches.push(batch)
  return batches
}

export async function getQuestionsByIds(topicId: string, ids: string[], signal: AbortSignal): Promise<Question[]> {
  const batches = questionIdBatches(ids)
  const byId = new Map<string, Question>()
  async function loadBatch() {
    while (!signal.aborted) {
      const next = batches.shift()
      if (!next) return
      const rows = await collect<QuestionRow>(({ from, to, count }) =>
        supabase!.from('questions').select(questionFields, { count })
          .eq('topic_id', topicId).in('id', next).order('id').range(from, to).abortSignal(signal))
      for (const row of rows) byId.set(row.id, toQuestion(row))
    }
  }
  await Promise.all([loadBatch(), loadBatch()])
  return ids.flatMap(id => byId.get(id) ?? [])
}

export async function* studyPages(topicId: string, signal: AbortSignal) {
  const request: PageRequest<QuestionRow> = range => orderedQuestions(topicId, range, true).abortSignal(signal)
  for await (const { rows, total } of pages(request, 100)) {
    const cards = rows.map(row => {
      const question = toQuestion(row)
      const searchText = [question.text, ...question.options.map(option => option.text)].join(' ').toLocaleLowerCase()
      return { ...question, searchText }
    })
    yield { cards, total }
  }
}

// Base64 images can be much larger than the rest of the topic combined.
export async function getStudyImageIds(topicId: string, signal: AbortSignal) {
  const rows = await collect<{ id: string }>(({ from, to, count }) =>
    supabase!.from('questions').select('id', { count }).eq('topic_id', topicId)
      .not('image', 'is', null).order('id').range(from, to).abortSignal(signal))
  return new Set(rows.map(row => row.id))
}

export async function getStudyImage(questionId: string, signal: AbortSignal): Promise<string | null> {
  const { data, error } = await supabase!.from('questions').select('image')
    .eq('id', questionId).abortSignal(signal).maybeSingle()
  if (error) throw error
  return data?.image ?? null
}

async function refreshCounts(topicId:string){const [{count:chapter_count,error:chapterError},{count:question_count,error:questionError}]=await Promise.all([supabase!.from('chapters').select('id',{count:'exact',head:true}).eq('topic_id',topicId),supabase!.from('questions').select('id',{count:'exact',head:true}).eq('topic_id',topicId)]);if(chapterError)throw chapterError;if(questionError)throw questionError;const{error}=await supabase!.from('topics').update({chapter_count:chapter_count??0,question_count:question_count??0}).eq('id',topicId);if(error)throw error;notifyChange()}
export async function createChapter(topicId:string,name:string){const{data:{user},error:authError}=await supabase!.auth.getUser();if(authError)throw authError;if(!user)throw new Error('forbidden');const{data:last,error:lastError}=await supabase!.from('chapters').select('ord').eq('topic_id',topicId).order('ord',{ascending:false}).limit(1).maybeSingle();if(lastError)throw lastError;const ord=(last?.ord??-1)+1;const{data,error}=await supabase!.from('chapters').insert({id:newId(),topic_id:topicId,owner_id:user.id,name:name.trim(),ord,question_count:0}).select('id').single();if(error)throw error;await refreshCounts(topicId);return data.id}
export async function renameChapter(chapterId:string,topicId:string,name:string){const{error}=await supabase!.from('chapters').update({name:name.trim()}).eq('id',chapterId);if(error)throw error;await refreshCounts(topicId)}
export async function removeChapter(chapterId:string,topicId:string){const{error}=await supabase!.from('chapters').delete().eq('id',chapterId);if(error)throw error;await refreshCounts(topicId)}
export async function saveQuestion(topicId:string,chapterId:string,question:Question){const{data:{user},error:authError}=await supabase!.auth.getUser();if(authError)throw authError;if(!user)throw new Error('forbidden');let ord=question.order;if(ord===undefined){const{data:last,error:lastError}=await supabase!.from('questions').select('ord').eq('chapter_id',chapterId).order('ord',{ascending:false}).limit(1).maybeSingle();if(lastError)throw lastError;ord=(last?.ord??-1)+1}const row={id:question.id,topic_id:topicId,chapter_id:chapterId,owner_id:user.id,source_id:question.sourceId??question.id,ord,body:question.text,image:question.image??null,options:question.options,is_multiple:question.isMultiple,is_difficult:question.isDifficult};const{error}=await supabase!.from('questions').upsert(row);if(error)throw error;const{error:chapterError}=await supabase!.from('chapters').update({question_count:await countChapterQuestions(chapterId)}).eq('id',chapterId);if(chapterError)throw chapterError;await refreshCounts(topicId)}
async function countChapterQuestions(chapterId:string){const{count,error}=await supabase!.from('questions').select('id',{count:'exact',head:true}).eq('chapter_id',chapterId);if(error)throw error;return count??0}
export async function removeQuestion(questionId:string,topicId:string,chapterId:string){const{error}=await supabase!.from('questions').delete().eq('id',questionId);if(error)throw error;const{error:chapterError}=await supabase!.from('chapters').update({question_count:await countChapterQuestions(chapterId)}).eq('id',chapterId);if(chapterError)throw chapterError;await refreshCounts(topicId)}

import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ChapterEditor from '../components/ChapterEditor'
import EmptyState from '../components/EmptyState'
import { createChapter, getChapters, getTopicQuestions } from '../db/topics'
import { friendly } from '../lib/dbErrors'
import { useI18n } from '../lib/useI18n'
import { currentLanguage } from '../lib/settings'
import type { Question } from '../types/quiz'

export default function ChapterEditPage() {
  const { topicId, chapterId } = useParams()
  const { t } = useI18n()
  const [questions, setQuestions] = useState<Question[]>([])
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const nav = useNavigate()

  useEffect(() => {
    if (!topicId || !chapterId || chapterId === 'new') return
    void Promise.all([getChapters(topicId), getTopicQuestions(topicId)])
      .then(([chapters, all]) => {
        setName(chapters.find(chapter => chapter.id === chapterId)?.name ?? t('editorSection'))
        setQuestions(all.filter(question => question.chapterId === chapterId))
      })
      .catch(cause => setError(friendly(cause, currentLanguage())))
  }, [topicId, chapterId, t])

  if (error) return <EmptyState>{error}</EmptyState>
  if (!topicId || !chapterId) return <EmptyState>{t('sectionNotFound')}</EmptyState>
  if (chapterId === 'new') return <main className="chapter-edit-page">
    <Link className="btn" to={`/topic/${encodeURIComponent(topicId)}`}>{t('backToTopicLabel')}</Link>
    <form className="card" onSubmit={event => {
      event.preventDefault()
      if (!name.trim()) return
      void createChapter(topicId, name).then(id => nav(`/topic/${encodeURIComponent(topicId)}/chapter/${encodeURIComponent(id)}/edit`)).catch(cause => setError(friendly(cause, currentLanguage())))
    }}>
      <h1>{t('newQuiz')}</h1>
      <label className="field">{t('sectionName')}<input autoFocus value={name} onChange={event => setName(event.target.value)}/></label>
      <button className="btn primary">{t('createAndEdit')}</button>
    </form>
  </main>
  return <main className="chapter-edit-page">
    <Link className="btn" to={`/topic/${encodeURIComponent(topicId)}`}>{t('backToTopicLabel')}</Link>
    <ChapterEditor topicId={topicId} chapterId={chapterId} chapterName={name} questions={questions} onChanged={setQuestions}/>
  </main>
}

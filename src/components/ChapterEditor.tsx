import { useEffect, useState } from 'react'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { newId } from '../lib/safe'
import type { Question, Option } from '../types/quiz'
import { saveQuestion, removeQuestion, getTopicQuestions } from '../db/topics'
import { notifyChange } from '../lib/useLive'
import { useI18n } from '../lib/useI18n'

const storageKey = (id: string) => `med-quiz:explanation:${id}`
function readExplanation(id: string) { try { return localStorage.getItem(storageKey(id)) ?? '' } catch { return '' } }
function writeExplanation(id: string, value: string) { try { localStorage.setItem(storageKey(id), value) } catch { /* Storage may be disabled. */ } }

export default function ChapterEditor({ topicId, chapterId, chapterName, questions }: { topicId: string; chapterId: string; chapterName: string; questions: Question[]; onChanged: (questions: Question[]) => void }) {
  const { t } = useI18n()
  const [items, setItems] = useState(questions)
  const [index, setIndex] = useState(0)
  const [message, setMessage] = useState('')
  useEffect(() => { setItems(questions); setIndex(0) }, [questions])
  const current = items[index]
  const patch = (values: Partial<Question>) => setItems(old => old.map((q, i) => i === index ? { ...q, ...values, isMultiple: (values.options ?? q.options).filter(o => o.isCorrect).length > 1 } : q))
  const add = () => { const q: Question = { id: newId(), text: '', options: [{ text: '', isCorrect: false }, { text: '', isCorrect: false }], isMultiple: false, isDifficult: false, chapterId }; setItems(old => [...old, q]); setIndex(items.length) }
  const save = async () => { if (!current) return; try { await saveQuestion(topicId, chapterId, current); writeExplanation(current.id, document.querySelector<HTMLTextAreaElement>('[data-explanation]')?.value ?? ''); setMessage(t('saveChanges')); notifyChange() } catch (error) { setMessage(friendly(error, currentLanguage())) } }
  const remove = async () => { if (!current) return; try { await removeQuestion(current.id, topicId, chapterId); const updated = await getTopicQuestions(topicId); setItems(updated.filter(q => q.chapterId === chapterId)); setIndex(Math.max(0, index - 1)); notifyChange() } catch (error) { setMessage(friendly(error, currentLanguage())) } }
  const imageFile = (file: File | undefined) => { if (!file) return; const reader = new FileReader(); reader.onload = () => patch({ image: typeof reader.result === 'string' ? reader.result : undefined }); reader.readAsDataURL(file) }
  if (!current) return <section className="card chapter-editor"><header className="row editor-toolbar"><h2>{chapterName}</h2><button className="btn primary" onClick={add}>{t('addQuestion')}</button></header><p className="muted">{t('noQuestionsInSection')}</p></section>
  return <section className="card chapter-editor">
    <header className="row editor-toolbar"><button className="btn" disabled={index === 0} onClick={() => setIndex(i => i - 1)} aria-label={t('studyPrevious')}>←</button><strong>{index + 1} / {items.length}</strong><button className="btn" disabled={index + 1 >= items.length} onClick={() => setIndex(i => i + 1)} aria-label={t('studyNext')}>→</button><button className="btn primary" onClick={add}>{t('addQuestion')}</button></header>
    <h2>{chapterName}</h2><span className={`pill answer-type ${current.isMultiple ? 'multiple' : 'single'}`}>{current.isMultiple ? t('multipleChoice') : t('singleChoice')}</span>
    <label className="field">{t('questionText')}<textarea value={current.text} onChange={e => patch({ text: e.target.value })}/></label>
    <label className="field">{t('image')}<input value={current.image?.startsWith('data:') ? '' : current.image ?? ''} placeholder={t('imageUrl')} onChange={e => patch({ image: e.target.value || undefined })}/><input type="file" accept="image/*" onChange={e => imageFile(e.target.files?.[0])}/></label>
    {current.image && <div className="editor-image"><img src={current.image} alt={t('questionPreview')}/><button className="btn" aria-label={t('removeImage')} onClick={() => patch({ image: undefined })}>×</button></div>}
    <h3>{t('answerOptions')}</h3>{current.options.map((option: Option, i: number) => <div className="editor-option" key={i}><input aria-label={t('optionLabel', { n: i + 1 })} value={option.text} onChange={e => patch({ options: current.options.map((v, j) => j === i ? { ...v, text: e.target.value } : v) })}/><label className={`correct-check ${option.isCorrect ? 'checked' : ''}`} title={t('correctAnswer')}><input type="checkbox" aria-label={t('correctAnswer')} checked={option.isCorrect} onChange={() => patch({ options: current.options.map((v, j) => j === i ? { ...v, isCorrect: !v.isCorrect } : v) })}/><span aria-hidden="true">✓</span></label><button type="button" className="option-remove" aria-label={t('removeOption')} onClick={() => patch({ options: current.options.filter((_, j) => j !== i) })}>×</button></div>)}
    <button className="btn" onClick={() => patch({ options: [...current.options, { text: '', isCorrect: false }] })}>{t('addAnswerOption')}</button>
    <label className="field">{t('explanation')}<textarea key={current.id} data-explanation defaultValue={readExplanation(current.id)} placeholder={t('privateNotePlaceholder')}/></label>
    <div className="row"><button className="btn primary" onClick={() => void save()}>{t('save')}</button><button className="btn danger" onClick={() => void remove()}>{t('deleteQuestion')}</button></div>{message && <p className="alert">{message}</p>}
  </section>
}

import { Icon } from './Icon'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Question } from '../types/quiz'
import { useI18n } from '../lib/useI18n'
import BookmarkIcon from './BookmarkIcon'

function ImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const [zoom, setZoom] = useState(1)
  const [closing, setClosing] = useState(false)
  const { t } = useI18n()
  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.setTimeout(onClose, reduced ? 0 : 260)
  }, [closing, onClose])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
      if (event.key === '+' || event.key === '=') setZoom(value => Math.min(4, value + .25))
      if (event.key === '-') setZoom(value => Math.max(.5, value - .25))
    }
    document.addEventListener('keydown', onKey)
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = oldOverflow
    }
  }, [close])

  return createPortal(<div className={`image-viewer-overlay ${closing ? 'is-closing' : ''}`} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) close() }}>
    <section className="image-viewer" role="dialog" aria-modal="true" aria-label={t('imageViewer')}>
      <header><span>{t('imageViewer')}</span><div>
        <button type="button" aria-label={t('zoomOut')} onClick={() => setZoom(value => Math.max(.5, value - .25))}>−</button>
        <output>{Math.round(zoom * 100)}%</output>
        <button type="button" aria-label={t('zoomIn')} onClick={() => setZoom(value => Math.min(4, value + .25))}>＋</button>
        <button type="button" className="image-viewer-close" aria-label={t('close')} onClick={close}>×</button>
      </div></header>
      <div className="image-viewer-canvas" onWheel={event => { if (event.deltaY) setZoom(value => Math.min(4, Math.max(.5, value + (event.deltaY < 0 ? .1 : -.1)))) }}>
        <img src={src} alt={t('enlargedImage')} style={{ transform: `scale(${zoom})` }}/>
      </div>
    </section>
  </div>, document.body)
}

interface QuestionCardProps {
  question: Question
  selected: number[]
  onToggle: (index: number) => void
  onDifficulty: () => void
  onCheck?: () => void
  checked?: boolean
  busy?: boolean
  showCheckButton?: boolean
  headerRight?: ReactNode
  footer?: ReactNode
}

export default function QuestionCard({ question, selected, onToggle, onDifficulty, onCheck = () => undefined, checked = false, busy = false, showCheckButton = true, headerRight, footer }: QuestionCardProps) {
  const [viewer, setViewer] = useState(false)
  const { t } = useI18n()
  return <article className={`card question-card ${question.isDifficult ? 'is-difficult' : ''}`}>
    <header className="question-card-header">
      <span className="question-number">ID {question.sourceId ?? question.order ?? '—'}</span>
      {headerRight ?? <button type="button" className={`difficulty-toggle ${question.isDifficult ? 'active' : ''}`} aria-pressed={question.isDifficult} onClick={onDifficulty}><BookmarkIcon active={question.isDifficult}/><span>{question.isDifficult ? t('unmarkDifficult') : t('markDifficult')}</span></button>}
    </header>
    <h2 key={question.id}>{question.text}</h2>
    {question.image && <button className="question-image-trigger" type="button" onClick={() => setViewer(true)} aria-label={t('openImage')}>
      <img src={question.image} alt={question.text} className="question-image"/><span>{t('clickToZoom')}</span>
    </button>}
    <span className={`question-type ${question.isMultiple ? 'multiple' : 'single'}`}>{question.isMultiple ? t('studyMultipleChoice') : t('studySingleChoice')}</span>
    <div className="question-options">
      {question.options.map((option, index) => {
        const state = checked ? option.isCorrect ? selected.includes(index) ? 'answer-correct' : 'answer-missed' : selected.includes(index) ? 'answer-wrong' : '' : ''
        return <button type="button" className={`question-option ${selected.includes(index) ? 'selected' : ''} ${state}`} key={`${question.id}-${index}`} aria-pressed={selected.includes(index)} onClick={() => onToggle(index)}><span className="answer-index" aria-hidden="true">{state ? <Icon name={state === 'answer-wrong' ? 'close' : 'check'}/> : index < 26 ? String.fromCharCode(65 + index) : index + 1}</span><span>{option.text}</span></button>
      })}
    </div>
    {(showCheckButton && !checked || footer) && <div className="question-card-controls">
      {footer}
      {!checked && showCheckButton && <button className="btn primary question-check" type="button" disabled={busy || !selected.length} onClick={onCheck}>{t('checkAnswer')}</button>}
    </div>}
    {viewer && question.image && <ImageViewer src={question.image} onClose={() => setViewer(false)}/>}
  </article>
}

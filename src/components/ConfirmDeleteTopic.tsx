import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../lib/useI18n'
import type { ru } from '../lib/locales/ru'

export default function ConfirmDeleteTopic({ name, onCancel, onConfirm, title, description }: {
  name?: string
  onCancel: () => void
  onConfirm: () => void
  title?: string
  description?: string
}) {
  const { t } = useI18n()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  const copy = description ?? t('deleteTopicWarning' as keyof typeof ru, { name: name ?? '' })
  return createPortal(<dialog className="sq-confirm" ref={ref} onCancel={onCancel} aria-labelledby="delete-topic-title" aria-describedby="delete-topic-info" onMouseDown={event => { if (event.target === event.currentTarget) onCancel() }}>
    <section className="confirm-dialog">
      <span className="confirm-icon" aria-hidden="true">!</span><h2 id="delete-topic-title">{title ?? t('deleteTopic')}</h2><p id="delete-topic-info">{copy}</p>
      <div className="row confirm-actions"><button className="btn" type="button" onClick={onCancel}>{t('cancel')}</button><button className="btn danger" type="button" onClick={onConfirm}>{title ?? t('deleteTopic')}</button></div>
    </section>
  </dialog>, document.body)
}

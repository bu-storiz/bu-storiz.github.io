import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useI18n } from '../lib/useI18n'
import type { ru } from '../lib/locales/ru'

export default function ConfirmDeleteTopic({ name, onCancel, onConfirm, title, description }: {
  name: string
  onCancel: () => void
  onConfirm: () => void
  title?: string
  description?: string
}) {
  const { t } = useI18n()
  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onCancel])
  const copy = description ?? t('deleteTopicWarning' as keyof typeof ru, { name })
  return createPortal(<div className="confirm-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onCancel() }}>
    <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-topic-title">
      <span className="confirm-icon" aria-hidden="true">!</span><h2 id="delete-topic-title">{title ?? t('deleteTopic')}</h2><p>{copy}</p>
      <div className="row confirm-actions"><button className="btn" type="button" onClick={onCancel}>{t('cancel')}</button><button className="btn danger" type="button" onClick={onConfirm}>{t('deleteTopic')}</button></div>
    </section>
  </div>, document.body)
}

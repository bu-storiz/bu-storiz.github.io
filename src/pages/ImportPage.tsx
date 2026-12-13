import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import FileImport from '../components/FileImport'
import PromptGenerator from '../components/PromptGenerator'
import { saveNormalizedTopic } from '../db/topics'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { useI18n } from '../lib/useI18n'
import { parseQuizText } from '../lib/importJson'

export default function ImportPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [success, setSuccess] = useState<{ id: string; name: string; skipped: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const importFile = async (file: File) => {
    setSuccess(null)
    setError('')
    setBusy(true)
    try {
      const parsed = parseQuizText(await file.text())
      if (!parsed.ok) throw new Error('invalid-file')
      const id = await saveNormalizedTopic(parsed.result.topic)
      setSuccess({ id, name: parsed.result.topic.name, skipped: parsed.result.warnings.length })
    } catch (cause) {
      setError(cause instanceof Error && cause.message === 'invalid-file' ? t('importInvalidFile') : t('importServerError', { reason: friendly(cause, currentLanguage()) }))
    } finally { setBusy(false) }
  }

  return <>
    <h1>{t('importTitle')}</h1>
    <p>{t('importIntro')}</p>
    <FileImport onFile={file => void importFile(file)} />
    {busy && <p className="muted" role="status">{t('loading')}</p>}
    {success && <div className="import-success" role="status">
      <span className="import-success-icon" aria-hidden="true">✓</span>
      <div><strong>{t('importComplete', { name: success.name })}</strong><p>{t('importSkipped', { count: success.skipped })}</p></div>
      <button className="btn primary" onClick={() => navigate(`/topic/${success.id}`)}>{t('openImportedTest')}</button>
    </div>}
    {error && <div className="import-error" role="alert"><strong>{t('importErrorTitle')}</strong><p>{error}</p></div>}
    <PromptGenerator />
  </>
}

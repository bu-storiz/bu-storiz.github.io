import { useState } from 'react'
import { parseQuizText } from '../lib/importJson'
import { useI18n } from '../lib/useI18n'

export default function TextParserBlock() {
  const { t } = useI18n()
  const [text, setText] = useState('')
  const [result, setResult] = useState('')
  return <section className="card">
    <h2>{t('checkFormat')}</h2>
    <p className="muted">{t('checkFormatDescription')}</p>
    <textarea rows={6} value={text} onChange={event => setText(event.target.value)} placeholder={t('checkFormatPlaceholder')}/>
    <button className="btn" onClick={() => { const parsed = parseQuizText(text); setResult(parsed.ok ? t('validFormat', { count: parsed.result.topic.quizChapters.length }) : parsed.error) }}>{t('checkText')}</button>
    {result && <p className="alert">{result}</p>}
  </section>
}

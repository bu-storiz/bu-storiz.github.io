import { useState } from 'react'
import { makePrompt } from '../lib/promptTemplate'
import { useI18n } from '../lib/useI18n'

const guideKeys = ['promptGuideStep1', 'promptGuideStep2', 'promptGuideStep3', 'promptGuideStep4', 'promptGuideStep5'] as const

export default function PromptGenerator() {
  const { t, lang } = useI18n()
  const [topic, setTopic] = useState('')
  const [count, setCount] = useState(25)
  const [sorted, setSorted] = useState(false)
  const [message, setMessage] = useState('')
  const [instructionsOpen, setInstructionsOpen] = useState(false)
  const prompt = makePrompt(topic || t('defaultPromptTopic'), count, sorted, lang)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt)
      setMessage(t('promptCopied'))
    } catch {
      const box = document.createElement('textarea')
      box.value = prompt
      box.style.position = 'fixed'
      box.style.opacity = '0'
      document.body.append(box)
      box.select()
      const copied = document.execCommand('copy')
      box.remove()
      setMessage(copied ? t('promptCopied') : t('promptCopyFailed'))
    }
  }

  return <section className="card prompt-card">
    <h2>{t('promptTitle')}</h2>
    <div className="prompt-instructions">
      <button type="button" className="prompt-instructions-toggle" aria-expanded={instructionsOpen} aria-controls="prompt-instructions-content" onClick={() => setInstructionsOpen(open => !open)}>
        <span>{t('promptGuideTitle')}</span><span className="prompt-instructions-icon" aria-hidden="true">＋</span>
      </button>
      <div id="prompt-instructions-content" className={'prompt-instructions-panel' + (instructionsOpen ? ' is-open' : '')} aria-hidden={!instructionsOpen}>
        <div className="prompt-instructions-content"><ol>
          {guideKeys.map(key => <li key={key}>{t(key)}</li>)}
        </ol></div>
      </div>
    </div>
    <label className="field">{t('theme')}<input value={topic || t('defaultPromptTopic')} onChange={event => setTopic(event.target.value)} /></label>
    <p className="prompt-count-caption">{t('promptQuestionCount')}</p>
    <div className="row prompt-controls">
      {[15, 25, 30, 50].map(number => <button type="button" className={'btn ' + (count === number ? 'primary' : '')} key={number} onClick={() => setCount(number)}>{number}</button>)}
      <label className="prompt-count"><span aria-hidden="true">N</span><input aria-label={t('promptQuestionCount')} type="number" min="1" max="5000" value={count} onChange={event => setCount(Math.max(1, Math.min(5000, Number(event.target.value) || 1)))} /></label>
      <label className="prompt-sort"><input type="checkbox" checked={sorted} onChange={event => setSorted(event.target.checked)} /> {t('sortByTopics')}</label>
    </div>
    <div className="prompt-preview"><textarea className="prompt-output" aria-label={t('promptOutputLabel')} readOnly value={prompt} /></div>
    <div className="row prompt-footer"><button type="button" className="btn primary" onClick={() => void copy()}>{t('copyPrompt')}</button>{message && <small role="status">{message}</small>}</div>
  </section>
}

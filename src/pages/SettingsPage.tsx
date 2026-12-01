import { useState } from 'react'
import { useI18n } from '../lib/useI18n'
import { getScale, getTheme, setScale, setTheme, type Theme } from '../lib/theme'
import { rpc } from '../db/api'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'

const supportUrl = import.meta.env.VITE_SUPPORT_URL?.trim() ?? ''
const isSupportUrl = (value: string): boolean => {
  try {
    const url = new URL(value)
    const paypal = url.hostname === 'paypal.me' || url.hostname === 'www.paypal.com' || url.hostname === 'paypal.com' || url.hostname.endsWith('.paypal.com')
    const koFi = url.hostname === 'ko-fi.com' || url.hostname === 'www.ko-fi.com'
    return url.protocol === 'https:' && (paypal || koFi)
  } catch { return false }
}

export default function SettingsPage() {
  const { t, lang, set } = useI18n()
  const [message, setMessage] = useState('')
  const [scale, setScaleState] = useState(getScale())
  const [theme, setThemeState] = useState<Theme>(getTheme())

  const reset = async (): Promise<void> => {
    if (!window.confirm(t('confirmReset'))) return
    try {
      await rpc<void>('reset_my_progress', {})
      setMessage(t('progressReset'))
    } catch (cause) { setMessage(friendly(cause, currentLanguage())) }
  }

  return <>
    <h1>{t('settings')}</h1>
    <p>{t('settingsDescription')}</p>
    <section className="settings-grid">
      <article className="card settings-card"><span className="settings-card-icon">◐</span><h2>{t('theme')}</h2>
        <label className="field">{t('theme')}<select value={theme} onChange={event => { const value = event.target.value as Theme; setThemeState(value); setTheme(value) }}><option value="system">{t('system')}</option><option value="light">{t('light')}</option><option value="dark">{t('dark')}</option></select></label>
        <label className="field">{t('scale')}<select value={scale} onChange={event => { const value = Number(event.target.value); setScaleState(value); setScale(value) }}>{[90, 100, 110, 125, 150, 175].map(value => <option value={value} key={value}>{value}%</option>)}</select></label>
      </article>
      <article className="card settings-card"><span className="settings-card-icon">文</span><h2>{t('language')}</h2><p className="muted">{t('languageDescription')}</p>
        <select aria-label={t('language')} value={lang} onChange={event => set(event.target.value as 'ru' | 'ro' | 'en')}><option value="ru">Русский</option><option value="ro">Română</option><option value="en">English</option></select>
      </article>
      <article className="card settings-card support-card"><span className="settings-card-icon support-icon" aria-hidden="true">♡</span><span className="support-eyebrow">SAN QUIZ</span><h2>{t('supportTitle')}</h2><p className="muted">{t('supportDescription')}</p>
        {isSupportUrl(supportUrl) ? <a className="btn primary support-button" href={supportUrl} target="_blank" rel="noopener noreferrer">{t('supportButton')} <span aria-hidden="true">↗</span></a> : <p className="support-setup-hint">{t('supportSetupHint')}</p>}
      </article>
      <article className="card settings-card settings-progress-card"><span className="settings-card-icon">↻</span><h2>{t('resetProgress')}</h2><p className="muted">{t('resetProgressDescription')}</p><button className="btn danger" type="button" onClick={() => void reset()}>{t('resetProgress')}</button>{message && <p className="alert" role="status">{message}</p>}</article>
    </section>
  </>
}

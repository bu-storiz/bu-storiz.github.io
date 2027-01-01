import ConfirmDeleteTopic from '../components/ConfirmDeleteTopic'
import { Icon } from '../components/Icon'
import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useAuth } from '../context/AuthContext'
import { useI18n } from '../lib/useI18n'
import { getScale, getTheme, setScale, setTheme, type Theme } from '../lib/theme'
import { rpc } from '../db/api'
import { friendly } from '../lib/dbErrors'
import { currentLanguage } from '../lib/settings'
import { supabase } from '../lib/supabase'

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
  const [confirming, setConfirming] = useState(false)
  const { t, lang, set } = useI18n()
  const { user } = useAuth()
  const [message, setMessage] = useState('')
  const [scale, setScaleState] = useState(getScale())
  const [theme, setThemeState] = useState<Theme>(getTheme())
  const [reportOpen, setReportOpen] = useState(false)
  const [reportSubject, setReportSubject] = useState('')
  const [reportMessage, setReportMessage] = useState('')
  const [reportResult, setReportResult] = useState('')
  const [reportBusy, setReportBusy] = useState(false)

  useEffect(() => {
    if (!reportOpen) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !reportBusy) setReportOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [reportOpen, reportBusy])

  const reset = async (): Promise<void> => {
    try {
      await rpc<void>('reset_my_progress', {})
      setMessage(t('progressReset'))
    } catch (cause) { setMessage(friendly(cause, currentLanguage())) }
  }

  const sendReport = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    if (!user || !supabase) {
      setReportResult(t('reportSendError'))
      return
    }
    setReportBusy(true)
    setReportResult('')
    const nickname = user.user_metadata.nickname
    const reporter = user.email ?? (typeof nickname === 'string' ? nickname : t('reporterGuest'))
    try {
      const { error } = await supabase.from('reports').insert({
        reporter,
        topic_name: reportSubject.trim(),
        question_text: t('settingsReportContext'),
        message: reportMessage.trim()
      })
      if (error) throw error
      setReportResult(t('reportSent'))
      setReportSubject('')
      setReportMessage('')
    } catch (cause) {
      setReportResult(friendly(cause, currentLanguage()))
    } finally {
      setReportBusy(false)
    }
  }

  return <>
    <h1>{t('settings')}</h1>
    <p>{t('settingsDescription')}</p>
    <section className="settings-grid">
      <article className="card settings-card"><span className="settings-card-icon"><Icon name="theme" /></span><h2>{t('theme')}</h2>
        <label className="field">{t('theme')}<select value={theme} onChange={event => { const value = event.target.value as Theme; setThemeState(value); setTheme(value) }}><option value="system">{t('system')}</option><option value="light">{t('light')}</option><option value="dark">{t('dark')}</option></select></label>
        <label className="field">{t('scale')}<select value={scale} onChange={event => { const value = Number(event.target.value); setScaleState(value); setScale(value) }}>{[90, 100, 110, 125, 150, 175].map(value => <option value={value} key={value}>{value}%</option>)}</select></label>
      </article>
      <article className="card settings-card"><span className="settings-card-icon"><Icon name="globe" /></span><h2>{t('language')}</h2><p className="muted">{t('languageDescription')}</p>
        <select aria-label={t('language')} value={lang} onChange={event => set(event.target.value as 'ru' | 'ro' | 'en')}><option value="ru">Русский</option><option value="ro">Română</option><option value="en">English</option></select>
      </article>
      <article className="card settings-card support-card"><span className="settings-card-icon support-icon" aria-hidden="true"><Icon name="heart" /></span><span className="support-eyebrow">SAN QUIZ</span><h2>{t('supportTitle')}</h2><p className="muted">{t('supportDescription')}</p>
        {isSupportUrl(supportUrl) ? <a className="btn primary support-button" href={supportUrl} target="_blank" rel="noopener noreferrer">{t('supportButton')} <span aria-hidden="true">↗</span></a> : <p className="support-setup-hint">{t('supportSetupHint')}</p>}
      </article>
      <article className="card settings-card settings-report-card"><span className="settings-card-icon" aria-hidden="true"><Icon name="mail" /></span><h2>{t('sendReportTitle')}</h2><p className="muted">{t('sendReportDescription')}</p><button className="btn primary settings-report-button" type="button" onClick={() => { setReportResult(''); setReportOpen(true) }}>{t('reportProblem')}</button></article>
      <article className="card settings-card settings-progress-card"><span className="settings-card-icon"><Icon name="reset" /></span><h2>{t('resetProgress')}</h2><p className="muted">{t('resetProgressDescription')}</p><button className="btn danger" type="button" onClick={() => setConfirming(true)}>{t('resetProgress')}</button>
      {confirming && <ConfirmDeleteTopic title={t('resetProgress')} description={t('confirmReset')}
        onCancel={() => setConfirming(false)} onConfirm={() => { setConfirming(false); void reset() }} />}{message && <p className="alert" role="status">{message}</p>}</article>
    </section>
    {reportOpen && createPortal(<div className="report-modal-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !reportBusy) setReportOpen(false) }}>
      <section className="report-modal card" role="dialog" aria-modal="true" aria-labelledby="settings-report-title">
        <div className="report-modal-heading"><span className="settings-card-icon" aria-hidden="true"><Icon name="mail" /></span><button className="report-modal-close" type="button" aria-label={t('closeSettings')} disabled={reportBusy} onClick={() => setReportOpen(false)}>×</button></div>
        <h2 id="settings-report-title">{t('sendReportTitle')}</h2><p className="muted">{t('sendReportDescription')}</p>
        <form className="settings-report-form" onSubmit={event => void sendReport(event)}>
          <label className="field">{t('reportSubject')}<input required maxLength={120} value={reportSubject} onChange={event => setReportSubject(event.target.value)} /></label>
          <label className="field">{t('reportText')}<textarea required maxLength={1000} rows={5} value={reportMessage} onChange={event => setReportMessage(event.target.value)} /></label>
          {reportResult && <p className={`alert ${reportResult === t('reportSent') ? 'success' : 'error'}`} role="status">{reportResult}</p>}
          <div className="report-modal-actions"><button className="btn" type="button" disabled={reportBusy} onClick={() => setReportOpen(false)}>{t('cancel')}</button><button className="btn primary" type="submit" disabled={reportBusy}>{reportBusy ? t('loading') : t('send')}</button></div>
        </form>
      </section>
    </div>, document.body)}
  </>
}

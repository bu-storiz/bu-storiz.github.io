import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { friendly } from '../lib/dbErrors'
import { currentLanguage, writeSetting } from '../lib/settings'
import { useI18n } from '../lib/useI18n'

type AuthMode = 'login' | 'register' | 'recover' | 'update-password'

export default function LoginPage({ recoveryMode = false }: { recoveryMode?: boolean }) {
  const { t } = useI18n()
  const { clearPasswordRecovery } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'update-password' : searchParams.get('mode') === 'register' ? 'register' : 'login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [message, setMessage] = useState('')
  const [confirmation, setConfirmation] = useState<'register' | 'recovery' | null>(null)
  const [busy, setBusy] = useState(false)
  const requestedNext = searchParams.get('next') ?? ''
  const nextPath = /^\/share\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedNext) ? requestedNext : ''

  const submit = async () => {
    setMessage('')
    if (!supabase) {
      setMessage(t('errorConfig'))
      return
    }
    if (mode === 'register' && !username.trim()) {
      setMessage(t('usernameRequired'))
      return
    }
    if (mode === 'update-password') {
      if (password.length < 8) {
        setMessage(t('passwordTooShort'))
        return
      }
      if (password !== passwordAgain) {
        setMessage(t('passwordMismatch'))
        return
      }
    }

    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        if (nextPath) writeSetting('pending-share-token', nextPath.slice('/share/'.length))
        navigate(nextPath || '/', { replace: true })
      } else if (mode === 'register') {
        if (nextPath) writeSetting('pending-share-token', nextPath.slice('/share/'.length))
        const callback = window.location.origin + window.location.pathname
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { nickname: username.trim() }, emailRedirectTo: callback }
        })
        if (error) throw error
        if (data.session) {
          await supabase.auth.signOut()
          setMessage(t('emailConfirmationRequired'))
        } else {
          setConfirmation('register')
          setMessage(t('emailConfirmationSent', { email: email.trim() }))
        }
      } else if (mode === 'recover') {
        const redirectTo = window.location.origin + window.location.pathname + '?auth=recovery'
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo })
        if (error) throw error
        setConfirmation('recovery')
        setMessage(t('passwordResetSent', { email: email.trim() }))
      } else {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        clearPasswordRecovery()
        navigate(nextPath || '/', { replace: true })
      }
    } catch (cause) {
      setMessage(friendly(cause, currentLanguage()))
    } finally {
      setBusy(false)
    }
  }

  if (confirmation) return <section className="card auth-card auth-confirmation">
    <span className="auth-mark" aria-hidden="true">✉</span>
    <h1>{t('emailCheckTitle')}</h1>
    <p>{message}</p>
    <p className="muted">{t('emailCheckDescription')}</p>
    <button className="btn" onClick={() => { setConfirmation(null); setMode('login'); setMessage('') }}>{t('backToLogin')}</button>
  </section>

  const title = mode === 'login' ? t('loginTitle') : mode === 'register' ? t('registerTitle') : mode === 'recover' ? t('passwordRecoveryTitle') : t('newPasswordTitle')
  const description = mode === 'login' ? t('loginDescription') : mode === 'register' ? t('registerDescription') : mode === 'recover' ? t('passwordRecoveryDescription') : t('newPasswordDescription')
  const submitLabel = mode === 'login' ? t('signIn') : mode === 'register' ? t('createAccount') : mode === 'recover' ? t('sendRecoveryLink') : t('saveNewPassword')

  return <section className="card auth-card">
    <Link className="auth-back" to="/">← {t('back')}</Link>
    <span className="auth-mark" aria-hidden="true">{mode === 'update-password' ? '🔒' : '✚'}</span>
    <h1>{title}</h1>
    <p className="muted">{description}</p>
    {mode === 'register' && <label className="field">{t('username')}<input autoComplete="username" maxLength={40} value={username} onChange={event => setUsername(event.target.value)}/></label>}
    {mode !== 'update-password' && <label className="field">{t('email')}<input type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/></label>}
    {mode !== 'recover' && <label className="field">{t(mode === 'update-password' ? 'newPassword' : 'password')}<input type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)}/></label>}
    {mode === 'update-password' && <label className="field">{t('repeatPassword')}<input type="password" autoComplete="new-password" value={passwordAgain} onChange={event => setPasswordAgain(event.target.value)}/></label>}
    {message && <p className="alert error" role="alert">{message}</p>}
    <button className="btn primary auth-submit" disabled={busy} onClick={() => void submit()}>{busy ? t('loading') : submitLabel}</button>
    {mode === 'login' && <button className="auth-mode-toggle" onClick={() => { setMode('recover'); setMessage('') }}>{t('forgotPassword')}</button>}
    {mode !== 'update-password' && <button className="auth-mode-toggle" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setMessage('') }}>{mode === 'login' ? t('switchToRegister') : t('switchToLogin')}</button>}
    {mode === 'recover' && <button className="auth-mode-toggle" onClick={() => { setMode('login'); setMessage('') }}>{t('backToLogin')}</button>}
  </section>
}

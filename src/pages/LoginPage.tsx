import { BrandMark, Icon } from '../components/Icon'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { googleEnabled, supabase } from '../lib/supabase'
import { authErrorMessage, authMessages, needsConfirmation } from '../lib/authMessages'
import { writeSetting } from '../lib/settings'
import { useI18n } from '../lib/useI18n'
import '../styles/login.css'

type AuthMode = 'login' | 'register' | 'recover' | 'update-password'

export default function LoginPage({ recoveryMode = false }: { recoveryMode?: boolean }) {
  const { lang, t } = useI18n()
  const copy = authMessages[lang]
  const { clearPasswordRecovery } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'update-password' : searchParams.get('mode') === 'register' ? 'register' : 'login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordAgain, setPasswordAgain] = useState('')
  const [message, setMessage] = useState(() => {
    const issue = searchParams.get('issue')
    return issue === 'expired' || issue === 'cancelled' || issue === 'callback' ? copy[issue] : ''
  })
  const [confirmation, setConfirmation] = useState<'register' | 'recovery' | 'unconfirmed' | null>(null)
  const [busy, setBusy] = useState<'google' | 'email' | null>(null)
  const callback = window.location.origin + window.location.pathname
  const requestedNext = searchParams.get('next') ?? ''
  const nextPath = /^\/share\/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestedNext) ? requestedNext : ''

  const rememberShare = () => {
    if (nextPath) writeSetting('pending-share-token', nextPath.slice('/share/'.length))
  }

  const showConfirmation = () => {
    rememberShare()
    setPassword('')
    setConfirmation('register')
    setMessage(t('emailConfirmationSent', { email: email.trim() }))
  }

  const resend = async () => {
    if (!supabase || busy) return
    setBusy('email')
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup', email: email.trim(), options: { emailRedirectTo: callback }
      })
      if (error) throw error
      showConfirmation()
    } catch (cause) {
      setMessage(authErrorMessage(cause, lang))
    } finally {
      setBusy(null)
    }
  }

  const continueWithGoogle = async () => {
    if (busy) return
    if (!supabase) return setMessage(t('errorConfig'))
    setMessage('')
    setBusy('google')
    try {
      if (!await googleEnabled()) return setMessage(copy.googleOff)
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: callback,
          queryParams: { prompt: 'select_account' },
          skipBrowserRedirect: true
        }
      })
      if (error) return setMessage(copy.callback)
      rememberShare()
      window.location.assign(data.url)
    } catch {
      setMessage(copy.network)
    } finally {
      setBusy(null)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setMessage('')
    if (!supabase) {
      setMessage(t('errorConfig'))
      return
    }
    if (mode === 'register' && !username.trim()) {
      setMessage(t('usernameRequired'))
      return
    }
    if (mode !== 'update-password' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setMessage(copy.invalidEmail)
      return
    }
    if ((mode === 'register' || mode === 'update-password') && password.length < 8) {
      setMessage(t('passwordTooShort'))
      return
    }
    if (mode === 'update-password' && password !== passwordAgain) {
      setMessage(t('passwordMismatch'))
      return
    }

    setBusy('email')
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
        navigate(nextPath || '/', { replace: true })
      } else if (mode === 'register') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { nickname: username.trim() }, emailRedirectTo: callback }
        })
        if (error) throw error
        if (data.session) return navigate(nextPath || '/', { replace: true })
        showConfirmation()
      } else if (mode === 'recover') {
        const redirectTo = callback + '?auth=recovery'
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
      if (mode === 'login' && needsConfirmation(cause)) {
        setPassword('')
        setConfirmation('unconfirmed')
      }
      setMessage(authErrorMessage(cause, lang))
    } finally {
      setBusy(null)
    }
  }

  if (confirmation) return <section className="card auth-card auth-confirmation">
    <span className="auth-mark" aria-hidden="true"><Icon name="mail" /></span>
    <h1>{t('emailCheckTitle')}</h1>
    <p role="status">{message}</p>
    {confirmation === 'unconfirmed'
      ? <button className="btn primary auth-submit" disabled={!!busy} onClick={() => void resend()}>{busy ? t('loading') : copy.resend}</button>
      : <p className="muted">{t('emailCheckDescription')}</p>}
    <button className="btn" disabled={!!busy} onClick={() => { setConfirmation(null); setMode('login'); setMessage('') }}>{t('backToLogin')}</button>
  </section>

  const title = mode === 'login' ? t('loginTitle') : mode === 'register' ? t('registerTitle') : mode === 'recover' ? t('passwordRecoveryTitle') : t('newPasswordTitle')
  const description = mode === 'login' ? t('loginDescription') : mode === 'register' ? t('registerDescription') : mode === 'recover' ? t('passwordRecoveryDescription') : t('newPasswordDescription')
  const submitLabel = mode === 'login' ? t('signIn') : mode === 'register' ? t('createAccount') : mode === 'recover' ? t('sendRecoveryLink') : t('saveNewPassword')

  return <section className="card auth-card">
    <Link className="auth-back" to="/">← {t('back')}</Link>
    <span className="auth-mark" aria-hidden="true">{mode === 'update-password' ? <Icon name="lock" /> : <BrandMark/>}</span>
    <h1>{title}</h1>
    <p className="muted">{description}</p>
    {(mode === 'login' || mode === 'register') && <>
      <button className="auth-google" type="button" disabled={!!busy} onClick={() => void continueWithGoogle()}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.09-1.93 3.27-4.77 3.27-8.09Z"/>
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
          <path fill="#FBBC05" d="M5.84 14.11a6.63 6.63 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9Z"/>
          <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.56 10.56 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/>
        </svg>
        {busy === 'google' ? t('loading') : copy.google}
      </button>
      <div className="auth-divider">{copy.divider}</div>
    </>}
    {message && <p className="alert error" role="alert">{message}</p>}
    <form className="auth-form" onSubmit={submit}>
      {mode === 'register' && <label className="field">{t('username')}<input name="nickname" required autoComplete="nickname" maxLength={40} value={username} onChange={event => setUsername(event.target.value)}/></label>}
      {mode !== 'update-password' && <label className="field">{t('email')}<input name="email" required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)}/></label>}
      {mode !== 'recover' && <label className="field">{t(mode === 'update-password' ? 'newPassword' : 'password')}<input name="password" required type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={event => setPassword(event.target.value)}/></label>}
      {mode === 'update-password' && <label className="field">{t('repeatPassword')}<input name="repeatPassword" required type="password" autoComplete="new-password" value={passwordAgain} onChange={event => setPasswordAgain(event.target.value)}/></label>}
      <button className="btn primary auth-submit" type="submit" disabled={!!busy}>{busy === 'email' ? t('loading') : submitLabel}</button>
    </form>
    {mode === 'login' && <button className="auth-mode-toggle" disabled={!!busy} onClick={() => { setMode('recover'); setPassword(''); setMessage('') }}>{t('forgotPassword')}</button>}
    {mode !== 'update-password' && <button className="auth-mode-toggle" disabled={!!busy} onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setPassword(''); setMessage('') }}>{mode === 'login' ? t('switchToRegister') : t('switchToLogin')}</button>}
  </section>
}

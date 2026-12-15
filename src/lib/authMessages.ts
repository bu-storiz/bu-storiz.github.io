import type { Language } from './i18nContext'
import { isRecord } from './safe'

const ru = {
  google: 'Продолжить с Google',
  divider: 'или по почте',
  googleOff: 'Вход через Google пока не подключён. Используйте почту и пароль.',
  cancelled: 'Вход отменён. Можно попробовать ещё раз.',
  expired: 'Ссылка недействительна или устарела. Запросите новое письмо.',
  callback: 'Не удалось завершить вход. Попробуйте ещё раз.',
  invalidEmail: 'Проверьте адрес электронной почты.',
  credentials: 'Проверьте адрес почты и пароль.',
  unconfirmed: 'Подтвердите почту по ссылке из письма, затем войдите.',
  resend: 'Отправить ссылку ещё раз',
  duplicate: 'Этот адрес уже зарегистрирован. Войдите или восстановите пароль.',
  weak: 'Выберите более надёжный пароль.',
  same: 'Новый пароль должен отличаться от старого.',
  disabled: 'Регистрация временно закрыта.',
  limited: 'Слишком много запросов. Подождите и попробуйте позже.',
  restricted: 'Почтовый сервис сайта пока не может отправить письмо на этот адрес.',
  mail: 'Не удалось отправить письмо. Попробуйте позже или сообщите администратору о сбое почты.',
  database: 'Сервер не смог сохранить профиль. Сообщите администратору об ошибке регистрации.',
  server: 'Сервис авторизации временно недоступен. Повторите попытку позже.',
  network: 'Не удалось связаться с сервером. Проверьте подключение и попробуйте снова.',
  failed: 'Не удалось выполнить запрос. Проверьте данные и попробуйте снова.'
}

export const authMessages: Record<Language, typeof ru> = {
  ru,
  ro: {
    google: 'Continuă cu Google',
    divider: 'sau prin e-mail',
    googleOff: 'Autentificarea cu Google nu este încă disponibilă. Folosește adresa de e-mail și parola.',
    cancelled: 'Autentificarea a fost anulată. Poți încerca din nou.',
    expired: 'Linkul nu este valid sau a expirat. Solicită un e-mail nou.',
    callback: 'Autentificarea nu a putut fi finalizată. Încearcă din nou.',
    invalidEmail: 'Verifică adresa de e-mail.',
    credentials: 'Verifică adresa de e-mail și parola.',
    unconfirmed: 'Confirmă adresa folosind linkul din e-mail, apoi autentifică-te.',
    resend: 'Retrimite linkul de confirmare',
    duplicate: 'Adresa este deja înregistrată. Autentifică-te sau resetează parola.',
    weak: 'Alege o parolă mai sigură.',
    same: 'Parola nouă trebuie să fie diferită de cea veche.',
    disabled: 'Înregistrarea este temporar indisponibilă.',
    limited: 'Prea multe cereri. Așteaptă și încearcă mai târziu.',
    restricted: 'Serviciul de e-mail al site-ului nu poate trimite încă mesaje la această adresă.',
    mail: 'E-mailul nu a putut fi trimis. Încearcă mai târziu sau anunță administratorul.',
    database: 'Serverul nu a putut salva profilul. Anunță administratorul despre eroarea de înregistrare.',
    server: 'Serviciul de autentificare este temporar indisponibil. Încearcă mai târziu.',
    network: 'Conexiunea la server a eșuat. Verifică conexiunea și încearcă din nou.',
    failed: 'Cererea a eșuat. Verifică datele și încearcă din nou.'
  },
  en: {
    google: 'Continue with Google',
    divider: 'or use email',
    googleOff: 'Google sign-in is not available yet. Use your email and password.',
    cancelled: 'Sign-in cancelled. You can try again.',
    expired: 'This link is invalid or expired. Request a new email.',
    callback: 'Could not finish signing in. Please try again.',
    invalidEmail: 'Check your email address.',
    credentials: 'Check your email address and password.',
    unconfirmed: 'Confirm your email using the link in your inbox, then sign in.',
    resend: 'Resend confirmation link',
    duplicate: 'This email is already registered. Sign in or reset your password.',
    weak: 'Choose a stronger password.',
    same: 'Choose a password different from your previous one.',
    disabled: 'Registration is temporarily closed.',
    limited: 'Too many requests. Wait a while and try again.',
    restricted: 'The site’s email service cannot send messages to this address yet.',
    mail: 'Could not send the email. Try again later or report the delivery problem to the administrator.',
    database: 'The server could not save your profile. Please report this registration error to the administrator.',
    server: 'The sign-in service is temporarily unavailable. Try again later.',
    network: 'Could not reach the server. Check your connection and try again.',
    failed: 'The request failed. Check your details and try again.'
  }
}

export function needsConfirmation(error: unknown): boolean {
  return isRecord(error) && (error.code === 'email_not_confirmed' || error.message === 'Email not confirmed')
}

export function authErrorMessage(error: unknown, language: Language): string {
  const copy = authMessages[language]
  if (!isRecord(error)) return copy.failed
  const detail = String(error.message ?? '').toLowerCase()
  if (needsConfirmation(error)) return copy.unconfirmed
  switch (error.code) {
    case 'invalid_credentials': return copy.credentials
    case 'email_address_invalid': return copy.invalidEmail
    case 'email_exists':
    case 'user_already_exists': return copy.duplicate
    case 'weak_password': return copy.weak
    case 'same_password': return copy.same
    case 'signup_disabled': return copy.disabled
    case 'email_address_not_authorized': return copy.restricted
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit': return copy.limited
  }
  if (error.status === 429 || detail.includes('rate limit')) return copy.limited
  if (detail.includes('database error saving new user')) return copy.database
  if (detail.includes('error sending') && detail.includes('email')) return copy.mail
  if (detail.includes('invalid login credentials')) return copy.credentials
  if (detail.includes('already registered')) return copy.duplicate
  if (Number(error.status) >= 500) return copy.server
  if (error.status === 0 || detail.includes('fetch') || detail.includes('network')) return copy.network
  return copy.failed
}

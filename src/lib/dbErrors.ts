import { isRecord } from './safe'

type Lang = 'ru' | 'ro' | 'en'

const copy = {
  ru: {
    limit: 'Достигнут лимит тем. Создайте аккаунт или измените лимит.',
    forbidden: 'Доступ запрещён для этого аккаунта.',
    large: 'Файл слишком большой или содержит слишком много вопросов.',
    config: 'Проверьте URL Supabase и ключ anon в .env.local.',
    generic: 'Не удалось выполнить запрос. Проверьте подключение и повторите попытку.',
    shareMissing: 'Эта ссылка недействительна или больше не доступна.',
    topicMissing: 'Тема не найдена или недоступна для публикации.',
    shareCreate: 'Не удалось создать ссылку. Попробуйте ещё раз.',
    shareImport: 'Не удалось добавить тему по ссылке. Попробуйте ещё раз.',
    guestIpLimit: 'С этой сети уже создан гостевой аккаунт. Войдите в него или создайте обычный аккаунт.',
    guestIpUnavailable: 'Не удалось проверить сеть. Попробуйте ещё раз или создайте обычный аккаунт.'
  },
  en: {
    limit: 'Topic limit reached. Create an account or adjust your limit.',
    forbidden: 'This account is not allowed to perform this action.',
    large: 'The file is too large or contains too many questions.',
    config: 'Check the Supabase URL and anon key in .env.local.',
    generic: 'The request failed. Check your connection and try again.',
    shareMissing: 'This share link is invalid or no longer available.',
    topicMissing: 'The topic was not found or cannot be shared.',
    shareCreate: 'Could not create the link. Please try again.',
    shareImport: 'Could not add the shared topic. Please try again.',
    guestIpLimit: 'A guest account has already been created from this network. Sign in or create a regular account.',
    guestIpUnavailable: 'We could not verify your network. Try again or create a regular account.'
  },
  ro: {
    limit: 'Limita de teme a fost atinsă. Creează un cont sau modifică limita.',
    forbidden: 'Acest cont nu are permisiunea pentru această acțiune.',
    large: 'Fișierul este prea mare sau conține prea multe întrebări.',
    config: 'Verifică URL-ul Supabase și cheia anon în .env.local.',
    generic: 'Cererea a eșuat. Verifică conexiunea și încearcă din nou.',
    shareMissing: 'Linkul de distribuire nu este valid sau nu mai este disponibil.',
    topicMissing: 'Tema nu a fost găsită sau nu poate fi distribuită.',
    shareCreate: 'Linkul nu a putut fi creat. Încearcă din nou.',
    shareImport: 'Tema distribuită nu a putut fi adăugată. Încearcă din nou.',
    guestIpLimit: 'Un cont de oaspete a fost deja creat din această rețea. Autentifică-te sau creează un cont obișnuit.',
    guestIpUnavailable: 'Rețeaua nu a putut fi verificată. Încearcă din nou sau creează un cont obișnuit.'
  }
} as const

function textFrom(value: unknown, depth = 0): string {
  if (typeof value === 'string') {
    const valueText = value.trim()
    if (depth < 2 && valueText.startsWith('{')) {
      try { return textFrom(JSON.parse(valueText) as unknown, depth + 1) }
      catch { return valueText }
    }
    return valueText
  }
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (depth > 3 || !isRecord(value)) return ''
  for (const key of ['message', 'error_description', 'details', 'hint', 'statusText']) {
    const text = textFrom(value[key], depth + 1)
    if (text) return text
  }
  return ''
}

export function friendly(error: unknown, language: Lang = 'ru'): string {
  const messages = copy[language]
  const text = textFrom(error)
  const marker = text.toLowerCase()
  if (!text || marker === '[object object]') return messages.generic
  if (marker.includes('share_not_found')) return messages.shareMissing
  if (marker.includes('topic_not_found')) return messages.topicMissing
  if (marker.includes('share_create_failed')) return messages.shareCreate
  if (marker.includes('share_import_failed')) return messages.shareImport
  if (marker.includes('guest_ip_limit')) return messages.guestIpLimit
  if (marker.includes('guest_ip_unavailable')) return messages.guestIpUnavailable
  if (marker.includes('topic_limit')) return messages.limit
  if (marker.includes('forbidden') || marker.includes('permission denied') || marker.includes('row-level security')) return messages.forbidden
  if (marker.includes('too_large')) return messages.large
  if (marker.includes('invalid path specified') || marker.includes('invalid supabase url')) return messages.config
  if (marker.includes('invalid login credentials') || marker.includes('invalid_credentials')) return ({ ru: 'Проверьте email и пароль.', en: 'Check your email and password.', ro: 'Verifică emailul și parola.' } as const)[language]
  if (marker.includes('email not confirmed')) return ({ ru: 'Подтвердите адрес электронной почты по ссылке из письма.', en: 'Confirm your email using the link we sent.', ro: 'Confirmă adresa de email folosind linkul primit.' } as const)[language]
  if (marker.includes('already registered') || marker.includes('user already exists')) return ({ ru: 'Этот адрес уже зарегистрирован. Войдите в аккаунт.', en: 'This email is already registered. Sign in instead.', ro: 'Acest email este deja înregistrat. Autentifică-te.' } as const)[language]
  if (marker.includes('format') || marker.includes('json') || marker.includes('формат')) return ({ ru: 'Файл не соответствует формату San Quiz v2.0.', en: 'The file does not match the San Quiz v2.0 format.', ro: 'Fișierul nu corespunde formatului San Quiz v2.0.' } as const)[language]
  if (marker.includes('failed to fetch') || marker.includes('network')) return messages.generic
  return text
}

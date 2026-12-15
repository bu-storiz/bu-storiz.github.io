import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { I18nProvider } from './lib/i18n'
import { configured, finishAuthRedirect } from './lib/supabase'
import { applyTheme, getScale, getTheme, setScale } from './lib/theme'
import { initialLanguage } from './lib/settings'
import './styles/base.css'
import './styles/components.css'
import './styles/extras.css'
import './styles/cloud.css'
import './styles/liquid-glass.css'

applyTheme(getTheme())
setScale(getScale())
if ('caches' in window) void caches.keys().then(keys => keys.forEach(key => void caches.delete(key)))

const root = document.getElementById('root')
if (root) {
  if (!configured) {
    const language = initialLanguage()
    const copy = {
      ru: ['Нужна настройка Supabase', 'Создайте файл .env по образцу .env.example и укажите публичные URL проекта и anon-ключ.'],
      en: ['Supabase setup required', 'Create a .env file from .env.example and add your public project URL and anon key.'],
      ro: ['Este necesară configurarea Supabase', 'Creează fișierul .env din .env.example și adaugă URL-ul public al proiectului și cheia anon.']
    }[language]
    root.innerHTML = `<main style="max-width:680px;margin:10vh auto;padding:24px;font:16px system-ui"><h1>${copy[0]}</h1><p>${copy[1]}</p></main>`
  } else {
    void finishAuthRedirect().finally(() => {
      createRoot(root).render(<HashRouter future={{ v7_relativeSplatPath: true, v7_startTransition: true }}><I18nProvider><AuthProvider><App /></AuthProvider></I18nProvider></HashRouter>)
    })
  }
}

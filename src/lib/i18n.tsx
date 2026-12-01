import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { en } from './locales/en'
import { ro } from './locales/ro'
import { ru } from './locales/ru'
import { initialLanguage, writeSetting } from './settings'
import { I18nContext, type Language, type TranslationDictionary, type TranslationValues } from './i18nContext'

const dictionaries: Record<Language, Record<keyof TranslationDictionary, string>> = { ru, en, ro }

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Language>(initialLanguage)
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const value = useMemo(() => ({
    lang,
    t: (key: keyof TranslationDictionary, values: TranslationValues = {}) => {
      let text = dictionaries[lang][key]
      for (const [name, value] of Object.entries(values)) text = text.replace(new RegExp(`\\{${name}\\}`, 'g'), String(value))
      return text
    },
    set: (language: Language) => {
      setLang(language)
      writeSetting('language', language)
      document.documentElement.lang = language
    }
  }), [lang])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

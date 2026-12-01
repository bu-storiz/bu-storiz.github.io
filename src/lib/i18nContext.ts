import { createContext } from 'react'
import { ru } from './locales/ru'

export type Language = 'ru' | 'ro' | 'en'
export type TranslationDictionary = typeof ru
export type TranslationValues = Record<string, string | number>

export const I18nContext = createContext<{
  lang: Language
  t: (key: keyof TranslationDictionary, values?: TranslationValues) => string
  set: (language: Language) => void
}>({ lang: 'ru', t: key => ru[key], set: () => undefined })

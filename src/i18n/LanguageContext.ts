import { createContext } from 'react'
import type { Interpolation, Lang, TranslationKey } from './types.ts'

export interface LanguageContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: (key: TranslationKey, values?: Interpolation) => string
}

export const LanguageContext = createContext<LanguageContextValue | null>(null)

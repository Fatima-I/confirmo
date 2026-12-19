import { useContext } from 'react'
import { LanguageContext } from './LanguageContext.ts'

export function useLang() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLang must be used within LanguageProvider')
  return { lang: context.lang, setLang: context.setLang }
}

export function useT() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useT must be used within LanguageProvider')
  return context.t
}

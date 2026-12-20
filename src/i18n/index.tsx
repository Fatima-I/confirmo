import { useEffect, useMemo, useState, type ReactNode } from 'react'
import en from './en.ts'
import ur from './ur.ts'
import { LanguageContext } from './LanguageContext.ts'
import type { LanguageContextValue } from './LanguageContext.ts'
import type { Lang, TranslationKey } from './types.ts'

type Dictionary = typeof en | typeof ur
const dictionaries: Record<Lang, Dictionary> = { en, ur }
const LANGUAGE_KEY = 'confirmo.lang'

function getInitialLanguage(): Lang {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) === 'ur' ? 'ur' : 'en'
  } catch {
    return 'en'
  }
}

function resolveString(dictionary: Dictionary, key: TranslationKey): string {
  let value: unknown = dictionary
  for (const part of key.split('.')) {
    if (typeof value !== 'object' || value === null || !(part in value)) {
      throw new Error(`Missing translation key: ${key}`)
    }
    value = value[part as keyof typeof value]
  }
  if (typeof value !== 'string') {
    throw new Error(`Translation key is not a string: ${key}`)
  }
  return value
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(getInitialLanguage)

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
    try {
      window.localStorage.setItem(LANGUAGE_KEY, lang)
    } catch {
      // The selected language still applies for this session when storage is unavailable.
    }
  }, [lang])

  // Another tab or frame of this site changed the language (the /demo page drives both of its
  // frames this way). A storage event only fires in the other documents, so this cannot loop.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== LANGUAGE_KEY) return
      setLang(event.newValue === 'ur' ? 'ur' : 'en')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo<LanguageContextValue>(() => ({
    lang,
    setLang,
    t: (key, values = {}) => resolveString(dictionaries[lang], key).replace(
      /\{(\w+)\}/g,
      (match, name: string) => String(values[name] ?? match),
    ),
  }), [lang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

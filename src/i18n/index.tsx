import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { LanguageContext } from './LanguageContext.ts'
import type { LanguageContextValue } from './LanguageContext.ts'
import { translate } from './translate.ts'
import type { Lang } from './types.ts'

const LANGUAGE_KEY = 'confirmo.lang'

function getInitialLanguage(): Lang {
  try {
    return window.localStorage.getItem(LANGUAGE_KEY) === 'ur' ? 'ur' : 'en'
  } catch {
    return 'en'
  }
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
    t: (key, values = {}) => translate(lang, key, values),
  }), [lang])

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

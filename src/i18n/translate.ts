import en from './en.ts'
import ur from './ur.ts'
import type { Interpolation, Lang, TranslationKey } from './types.ts'

type Dictionary = typeof en | typeof ur
const dictionaries: Record<Lang, Dictionary> = { en, ur }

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

/** Text in a given language, independent of the page's current language (for example an order's own language). */
export function translate(lang: Lang, key: TranslationKey, values: Interpolation = {}): string {
  return resolveString(dictionaries[lang], key).replace(
    /\{(\w+)\}/g,
    (match, name: string) => String(values[name] ?? match),
  )
}

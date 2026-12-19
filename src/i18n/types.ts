import type en from './en.ts'

type Dictionary = typeof en

export type Lang = 'en' | 'ur'
export type LeafPaths<T> = {
  [K in keyof T & string]: T[K] extends string ? K : `${K}.${LeafPaths<T[K]>}`
}[keyof T & string]
export type TranslationKey = LeafPaths<Dictionary>
export type Interpolation = Record<string, string | number>

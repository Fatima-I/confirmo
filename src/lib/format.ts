import type { Lang } from './types.ts'

export function formatMoney(amount: number, lang: Lang = 'en'): string {
  const locale = lang === 'ur' ? 'ur-PK' : 'en-PK'
  return `Rs ${new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(amount)}`
}

export function formatDateTime(value: string | Date, lang: Lang = 'en'): string {
  const date = value instanceof Date ? value : new Date(value)
  return new Intl.DateTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', {
    timeZone: 'Asia/Karachi',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function relativeTime(value: string | Date, now = new Date(), lang: Lang = 'en'): string {
  const date = value instanceof Date ? value : new Date(value)
  const seconds = Math.round((date.getTime() - now.getTime()) / 1000)
  const intervals: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['year', 60 * 60 * 24 * 365],
    ['month', 60 * 60 * 24 * 30],
    ['week', 60 * 60 * 24 * 7],
    ['day', 60 * 60 * 24],
    ['hour', 60 * 60],
    ['minute', 60],
  ]
  const formatter = new Intl.RelativeTimeFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', { numeric: 'auto' })

  for (const [unit, interval] of intervals) {
    if (Math.abs(seconds) >= interval) {
      return formatter.format(Math.round(seconds / interval), unit)
    }
  }

  return formatter.format(seconds, 'second')
}

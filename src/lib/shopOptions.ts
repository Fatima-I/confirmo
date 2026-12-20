import type { TranslationKey } from '../i18n/types.ts'

export const EXPIRY_HOURS = [24, 48, 72, 168] as const

export const SHOP_COLOURS = [
  { value: '#17624A', label: 'newOrder.shopColourGreen' },
  { value: '#E8A317', label: 'newOrder.shopColourSaffron' },
  { value: '#B3261E', label: 'newOrder.shopColourRed' },
  { value: '#1F1D18', label: 'newOrder.shopColourInk' },
  { value: '#8C5A43', label: 'newOrder.shopColourClay' },
  { value: '#60765A', label: 'newOrder.shopColourSage' },
] as const satisfies readonly { value: string; label: TranslationKey }[]

/** The listed expiry closest to a stored number of hours. */
export function nearestExpiry(hours: number): (typeof EXPIRY_HOURS)[number] {
  return EXPIRY_HOURS.reduce<(typeof EXPIRY_HOURS)[number]>((closest, candidate) =>
    Math.abs(candidate - hours) < Math.abs(closest - hours) ? candidate : closest,
  EXPIRY_HOURS[0])
}

export function expiryLabelKey(hours: (typeof EXPIRY_HOURS)[number]): TranslationKey {
  return `newOrder.expiry${hours}`
}

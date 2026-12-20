import type { PaymentMethod } from './types.ts'

export const MIN_ADVANCE_PERCENT = 10
export const MAX_ADVANCE_PERCENT = 100

/** Amount paid before delivery. Mirrors the server: ceil(total * percent / 100), capped at the total. */
export function advanceAmount(total: number, percent: number): number {
  return Math.min(total, Math.ceil((total * percent) / 100))
}

/** Amount left to collect on delivery after the advance. */
export function balanceAmount(total: number, percent: number): number {
  return total - advanceAmount(total, percent)
}

export function isValidAdvancePercent(percent: number): boolean {
  return Number.isInteger(percent) && percent >= MIN_ADVANCE_PERCENT && percent <= MAX_ADVANCE_PERCENT
}

export type PaymentSplit =
  | { kind: 'advance'; advance: number; balance: number }
  | { kind: 'cod'; total: number }

/** Payment split of a confirmed order, from the amounts the server stored. */
export function orderPaymentSplit(order: {
  payment_method: PaymentMethod | null
  total: number
  advance_due: number
}): PaymentSplit | null {
  if (order.payment_method === 'advance') {
    const advance = Math.min(order.total, Math.max(0, order.advance_due))
    return { kind: 'advance', advance, balance: order.total - advance }
  }
  if (order.payment_method === 'cod') return { kind: 'cod', total: order.total }
  return null
}

/** Methods a shop accepts. Falls back to cash on delivery if a shop somehow has neither. */
export function acceptedMethods(shop: { pay_cod: boolean; pay_advance: boolean }): PaymentMethod[] {
  const methods: PaymentMethod[] = []
  if (shop.pay_cod) methods.push('cod')
  if (shop.pay_advance) methods.push('advance')
  return methods.length ? methods : ['cod']
}

export const ADVANCE_PRESETS = [25, 50, 75, 100] as const
export type AdvancePreset = (typeof ADVANCE_PRESETS)[number] | 'custom'

/** Which segment shows a stored percent: a preset when it matches one, otherwise Custom. */
export function presetForPercent(percent: number): AdvancePreset {
  return (ADVANCE_PRESETS as readonly number[]).includes(percent) ? (percent as AdvancePreset) : 'custom'
}

/** The percent the seller chose, or NaN when the custom value is not a whole number. */
export function percentFromPreset(preset: AdvancePreset, customPercent: string): number {
  if (preset !== 'custom') return preset
  const trimmed = customPercent.trim()
  return /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : Number.NaN
}

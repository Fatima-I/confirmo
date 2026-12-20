import {
  isValidAdvancePercent,
  MAX_ADVANCE_PERCENT,
  percentFromPreset,
  presetForPercent,
  type AdvancePreset,
} from './payment.ts'
import { accountsFromDrafts, draftsAreValid, draftsFromPayment, type PaymentAccountDraft } from './paymentMethods.ts'
import type { PaymentAccount, Shop } from './types.ts'

/** Form state for "How do you take payment?" plus the payment accounts. */
export interface PaymentTermsValue {
  payCod: boolean
  payAdvance: boolean
  preset: AdvancePreset
  customPercent: string
  drafts: PaymentAccountDraft[]
}

export interface PaymentTermsResult {
  pay_cod: boolean
  pay_advance: boolean
  advance_percent: number
  payment: { methods: PaymentAccount[] }
}

export function emptyPaymentTerms(): PaymentTermsValue {
  return { payCod: true, payAdvance: false, preset: 50, customPercent: '', drafts: [] }
}

export function paymentTermsFromShop(shop: Pick<Shop, 'pay_cod' | 'pay_advance' | 'advance_percent' | 'payment'>): PaymentTermsValue {
  const preset = presetForPercent(shop.advance_percent)
  return {
    payCod: shop.pay_cod,
    payAdvance: shop.pay_advance,
    preset,
    customPercent: preset === 'custom' ? String(shop.advance_percent) : '',
    drafts: draftsFromPayment(shop.payment),
  }
}

export function advancePercentOf(value: PaymentTermsValue): number {
  return percentFromPreset(value.preset, value.customPercent)
}

/** At least one method on; with advance on, a valid percent and at least one fully filled account. */
export function isPaymentTermsValid(value: PaymentTermsValue): boolean {
  if (!value.payCod && !value.payAdvance) return false
  if (!value.payAdvance) return true
  return isValidAdvancePercent(advancePercentOf(value)) && draftsAreValid(value.drafts)
}

/** What the server stores. With advance off the accounts list is sent empty. */
export function paymentTermsResult(value: PaymentTermsValue): PaymentTermsResult {
  return {
    pay_cod: value.payCod,
    pay_advance: value.payAdvance,
    advance_percent: value.payAdvance ? advancePercentOf(value) : MAX_ADVANCE_PERCENT,
    payment: { methods: value.payAdvance ? accountsFromDrafts(value.drafts) : [] },
  }
}

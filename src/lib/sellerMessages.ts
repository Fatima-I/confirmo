import type { Interpolation, Lang, TranslationKey } from '../i18n/types.ts'
import { customerLinkFor } from './sellerSession.ts'

export type MessageLanguage = 'en' | 'ur' | 'roman'
export type CustomerMessageKind = 'confirmed' | 'accepted' | 'dispatched' | 'delivered' | 'cancelled' | 'reminder'

type Translate = (key: TranslationKey, values?: Interpolation) => string

const LANGUAGE_SUFFIX: Record<MessageLanguage, 'En' | 'Ur' | 'Roman'> = {
  en: 'En',
  ur: 'Ur',
  roman: 'Roman',
}

/** Urdu orders get Urdu; English orders get Roman Urdu, which most customers in Pakistan read in chats. */
export function defaultMessageLanguage(lang: Lang): MessageLanguage {
  return lang === 'ur' ? 'ur' : 'roman'
}

export function formatMessageAmount(amount: number, rupeesLabel: string): string {
  return `${rupeesLabel} ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(amount)}`
}

/** Tidies a filled template when an optional value such as the customer's name is empty. */
function tidy(message: string): string {
  return message
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([!,.?،۔])/g, '$1')
    .replace(/([!,.?،۔])(?=[!,.?،۔])/g, '')
    .replace(/^[\s,،]+/, '')
    .trim()
    .replace(/^[a-z]/, (letter) => letter.toUpperCase())
}

export interface CustomerMessageInput {
  kind: CustomerMessageKind
  language: MessageLanguage
  customer: string | null
  shop: string
  code: string
  total: string
  link: string
  courier?: string | null
  tracking?: string | null
  /** For 'accepted': the customer paid an advance, so the message also says the payment arrived. */
  paidAdvance?: boolean
}

function messageVariant(input: CustomerMessageInput): string {
  if (input.kind === 'dispatched' && !input.tracking?.trim()) return 'dispatchedNoTracking'
  if (input.kind === 'accepted' && input.paidAdvance) return 'acceptedAdvance'
  return input.kind
}

export function buildCustomerMessage(t: Translate, input: CustomerMessageInput): string {
  const variant = messageVariant(input)
  const key = `sellerBoard.messages.${variant}${LANGUAGE_SUFFIX[input.language]}` as TranslationKey
  return tidy(t(key, {
    customer: input.customer?.trim() ?? '',
    shop: input.shop,
    code: input.code,
    total: input.total,
    link: input.link,
    courier: input.courier?.trim() ?? '',
    tracking: input.tracking?.trim() ?? '',
  }))
}

/** Everything needed to tell one customer about one order. */
export interface TellCustomerTarget {
  kind: CustomerMessageKind
  orderId: string
  code: string
  customerName: string | null
  customerPhone: string | null
  total: number
  lang: Lang
  courier?: string | null
  tracking?: string | null
  paidAdvance?: boolean
}

export function buildTargetMessage(t: Translate, target: TellCustomerTarget, shopName: string, language: MessageLanguage): string {
  return buildCustomerMessage(t, {
    kind: target.kind,
    language,
    customer: target.customerName,
    shop: shopName,
    code: target.code,
    total: formatMessageAmount(target.total, t('common.rupees')),
    link: customerLinkFor(target.orderId),
    courier: target.courier,
    tracking: target.tracking,
    paidAdvance: target.paidAdvance,
  })
}

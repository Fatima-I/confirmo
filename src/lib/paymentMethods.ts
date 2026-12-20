import { isValidPkPhone, normalizePkPhone } from './phone.ts'
import type { PaymentAccount, PaymentAccountType, PaymentDetails } from './types.ts'

export const MAX_PAYMENT_ACCOUNTS = 10
export const MAX_PAYMENT_FIELD_LENGTH = 200

export const PAYMENT_ACCOUNT_TYPES: readonly PaymentAccountType[] = [
  'jazzcash',
  'easypaisa',
  'sadapay',
  'nayapay',
  'bank',
  'other',
]

const WALLET_TYPES: ReadonlySet<PaymentAccountType> = new Set(['jazzcash', 'easypaisa', 'sadapay', 'nayapay'])

/** Mobile wallets: one of each per shop, and the account number is a Pakistani mobile number. */
export function isWalletType(type: PaymentAccountType): boolean {
  return WALLET_TYPES.has(type)
}

/** Bank accounts and "Other" may be added more than once. */
export function allowsMultiple(type: PaymentAccountType): boolean {
  return !isWalletType(type)
}

export type PaymentAccountField = 'label' | 'bank_name' | 'account_title' | 'account_number'

/** Fields the seller fills for each type, in display order. All of them are required. */
export function fieldsFor(type: PaymentAccountType): PaymentAccountField[] {
  if (type === 'bank') return ['bank_name', 'account_title', 'account_number']
  if (type === 'other') return ['label', 'account_title', 'account_number']
  return ['account_title', 'account_number']
}

export interface PaymentAccountDraft {
  /** Local key for React lists; never sent to the server. */
  key: string
  type: PaymentAccountType
  label: string
  bank_name: string
  account_title: string
  account_number: string
}

export type PaymentFieldError = 'required' | 'phone'

let draftCounter = 0

export function newPaymentDraft(type: PaymentAccountType, values: Partial<Omit<PaymentAccountDraft, 'key' | 'type'>> = {}): PaymentAccountDraft {
  draftCounter += 1
  return {
    key: `account-${draftCounter}`,
    type,
    label: values.label ?? '',
    bank_name: values.bank_name ?? '',
    account_title: values.account_title ?? '',
    account_number: values.account_number ?? '',
  }
}

function isAccountType(value: unknown): value is PaymentAccountType {
  return typeof value === 'string' && (PAYMENT_ACCOUNT_TYPES as readonly string[]).includes(value)
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim().slice(0, MAX_PAYMENT_FIELD_LENGTH)
  return trimmed || undefined
}

function accountFrom(type: PaymentAccountType, raw: {
  label?: unknown
  bank_name?: unknown
  account_title?: unknown
  account_number?: unknown
}): PaymentAccount | null {
  const accountNumber = cleanString(raw.account_number)
  if (!accountNumber) return null
  const account: PaymentAccount = { type, account_number: accountNumber }
  const label = cleanString(raw.label)
  const bankName = cleanString(raw.bank_name)
  const accountTitle = cleanString(raw.account_title)
  if (label && type === 'other') account.label = label
  if (bankName && type === 'bank') account.bank_name = bankName
  if (accountTitle) account.account_title = accountTitle
  return account
}

/**
 * Accounts of a shop, newest shape first. Shops saved before `methods` existed
 * keep flat keys; those are turned into accounts here for display only.
 */
export function paymentAccountsOf(payment: PaymentDetails | null | undefined): PaymentAccount[] {
  if (!payment || typeof payment !== 'object') return []

  if (Array.isArray(payment.methods)) {
    return payment.methods
      .flatMap((method) => {
        if (!method || typeof method !== 'object' || !isAccountType(method.type)) return []
        const account = accountFrom(method.type, method)
        return account ? [account] : []
      })
      .slice(0, MAX_PAYMENT_ACCOUNTS)
  }

  const accountTitle = payment.account_title
  const legacy: PaymentAccount[] = []
  const jazzcash = accountFrom('jazzcash', { account_title: accountTitle, account_number: payment.jazzcash })
  const easypaisa = accountFrom('easypaisa', { account_title: accountTitle, account_number: payment.easypaisa })
  const bank = accountFrom('bank', {
    bank_name: payment.bank_name,
    account_title: accountTitle,
    account_number: payment.bank_account,
  })
  if (jazzcash) legacy.push(jazzcash)
  if (easypaisa) legacy.push(easypaisa)
  if (bank) legacy.push(bank)
  return legacy
}

export function draftsFromPayment(payment: PaymentDetails | null | undefined): PaymentAccountDraft[] {
  return paymentAccountsOf(payment).map((account) => newPaymentDraft(account.type, account))
}

export function draftHasData(draft: PaymentAccountDraft): boolean {
  return fieldsFor(draft.type).some((field) => draft[field].trim() !== '')
}

export function draftErrors(draft: PaymentAccountDraft): Partial<Record<PaymentAccountField, PaymentFieldError>> {
  const errors: Partial<Record<PaymentAccountField, PaymentFieldError>> = {}
  for (const field of fieldsFor(draft.type)) {
    if (!draft[field].trim()) errors[field] = 'required'
  }
  if (!errors.account_number && isWalletType(draft.type) && !isValidPkPhone(draft.account_number)) {
    errors.account_number = 'phone'
  }
  return errors
}

export function draftIsComplete(draft: PaymentAccountDraft): boolean {
  return Object.keys(draftErrors(draft)).length === 0
}

/** True when there is at least one account and every account is fully filled. */
export function draftsAreValid(drafts: readonly PaymentAccountDraft[]): boolean {
  return drafts.length > 0 && drafts.length <= MAX_PAYMENT_ACCOUNTS && drafts.every(draftIsComplete)
}

/** Accounts in the shape the server stores. Wallet numbers are saved as 03XXXXXXXXX. */
export function accountsFromDrafts(drafts: readonly PaymentAccountDraft[]): PaymentAccount[] {
  return drafts
    .slice(0, MAX_PAYMENT_ACCOUNTS)
    .flatMap((draft) => {
      const number = isWalletType(draft.type)
        ? normalizePkPhone(draft.account_number) ?? draft.account_number
        : draft.account_number
      const account = accountFrom(draft.type, { ...draft, account_number: number })
      return account ? [account] : []
    })
}

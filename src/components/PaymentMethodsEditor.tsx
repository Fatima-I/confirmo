import { useEffect, useRef, useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import { Field } from './ui/Field.tsx'
import { useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import {
  allowsMultiple,
  draftErrors,
  draftHasData,
  fieldsFor,
  isWalletType,
  MAX_PAYMENT_ACCOUNTS,
  MAX_PAYMENT_FIELD_LENGTH,
  newPaymentDraft,
  PAYMENT_ACCOUNT_TYPES,
  type PaymentAccountDraft,
  type PaymentAccountField,
} from '../lib/paymentMethods.ts'
import type { PaymentAccountType } from '../lib/types.ts'

interface PaymentMethodsEditorProps {
  /** Prefix for element ids, so two editors can share a page. */
  idPrefix: string
  drafts: PaymentAccountDraft[]
  onChange: (drafts: PaymentAccountDraft[]) => void
  /** Show inline errors for empty or invalid fields (after the seller tried to save). */
  showErrors: boolean
  className?: string
}

function fieldLabelKey(type: PaymentAccountType, field: PaymentAccountField): TranslationKey {
  if (field === 'label') return 'paymentAccounts.fields.label'
  if (field === 'bank_name') return 'paymentAccounts.fields.bankName'
  if (field === 'account_title') return 'paymentAccounts.fields.accountTitle'
  if (isWalletType(type)) return 'paymentAccounts.fields.walletNumber'
  if (type === 'bank') return 'paymentAccounts.fields.bankNumber'
  return 'paymentAccounts.fields.number'
}

export function PaymentMethodsEditor({ className = '', drafts, idPrefix, onChange, showErrors }: PaymentMethodsEditorProps) {
  const t = useT()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const focusKeyRef = useRef<string | null>(null)
  const atLimit = drafts.length >= MAX_PAYMENT_ACCOUNTS
  const titleId = `${idPrefix}-title`

  useEffect(() => {
    const key = focusKeyRef.current
    if (!key) return
    focusKeyRef.current = null
    const draft = drafts.find((candidate) => candidate.key === key)
    if (!draft) return
    document.getElementById(`${idPrefix}-${key}-${fieldsFor(draft.type)[0]}`)?.focus()
  }, [drafts, idPrefix])

  const typeLabel = (type: PaymentAccountType) => t(`paymentAccounts.types.${type}`)

  const addDraft = (type: PaymentAccountType) => {
    if (atLimit) return
    const draft = newPaymentDraft(type)
    const lastIndex = drafts.findLastIndex((candidate) => candidate.type === type)
    const next = [...drafts]
    next.splice(lastIndex === -1 ? next.length : lastIndex + 1, 0, draft)
    focusKeyRef.current = draft.key
    onChange(next)
  }

  const removeDrafts = (keys: ReadonlySet<string>, type: PaymentAccountType) => {
    setConfirming(null)
    setAnnouncement(t('paymentAccounts.removed', { type: typeLabel(type) }))
    onChange(drafts.filter((draft) => !keys.has(draft.key)))
  }

  const toggleType = (type: PaymentAccountType) => {
    const ofType = drafts.filter((draft) => draft.type === type)
    if (!ofType.length) {
      setConfirming(null)
      addDraft(type)
      return
    }
    const confirmKey = `chip:${type}`
    if (ofType.some(draftHasData) && confirming !== confirmKey) {
      setConfirming(confirmKey)
      return
    }
    removeDrafts(new Set(ofType.map((draft) => draft.key)), type)
  }

  const removeOne = (draft: PaymentAccountDraft) => {
    const confirmKey = `card:${draft.key}`
    if (draftHasData(draft) && confirming !== confirmKey) {
      setConfirming(confirmKey)
      return
    }
    removeDrafts(new Set([draft.key]), draft.type)
  }

  const updateDraft = (key: string, field: PaymentAccountField, value: string) => {
    onChange(drafts.map((draft) => (draft.key === key ? { ...draft, [field]: value } : draft)))
  }

  return (
    <section className={`pay-accounts ${className}`.trim()} aria-labelledby={titleId}>
      <h3 className="pay-accounts__title" id={titleId}>{t('paymentAccounts.title')}</h3>
      <p className="pay-accounts__intro">{t('paymentAccounts.intro')}</p>

      <div className="pay-accounts__chips" role="group" aria-labelledby={titleId}>
        {PAYMENT_ACCOUNT_TYPES.map((type) => {
          const count = drafts.filter((draft) => draft.type === type).length
          const isOn = count > 0
          const isConfirming = confirming === `chip:${type}`
          return (
            <button
              aria-pressed={isOn}
              className={`pay-accounts__chip${isConfirming ? ' pay-accounts__chip--confirm' : ''}`}
              disabled={!isOn && atLimit}
              key={type}
              onBlur={() => {
                if (isConfirming) setConfirming(null)
              }}
              onClick={() => toggleType(type)}
              type="button"
            >
              <span className="pay-accounts__chip-check" aria-hidden="true">
                {isOn && <Check size={16} strokeWidth={1.75} />}
              </span>
              <span className="pay-accounts__chip-label">
                {isConfirming ? t('paymentAccounts.chipRemoveConfirm', { type: typeLabel(type) }) : typeLabel(type)}
              </span>
              {count > 1 && !isConfirming && <span className="pay-accounts__chip-count" dir="ltr">×{count}</span>}
            </button>
          )
        })}
      </div>
      <p className="visually-hidden" aria-live="polite">{announcement}</p>

      {showErrors && drafts.length === 0 && (
        <p className="field__error" id={`${idPrefix}-none`} role="alert">{t('paymentAccounts.needOne')}</p>
      )}

      {drafts.length > 0 && (
        <div className="pay-accounts__cards">
          {drafts.map((draft) => {
            const sameType = drafts.filter((candidate) => candidate.type === draft.type)
            const position = sameType.indexOf(draft) + 1
            const isLastOfType = sameType[sameType.length - 1] === draft
            const heading = sameType.length > 1
              ? t('paymentAccounts.accountNumbered', { type: typeLabel(draft.type), number: position })
              : typeLabel(draft.type)
            const errors = showErrors ? draftErrors(draft) : {}
            const headingId = `${idPrefix}-${draft.key}-heading`
            const isConfirming = confirming === `card:${draft.key}`
            return (
              <div className="pay-accounts__card-group" key={draft.key}>
                <fieldset className="pay-accounts__card" aria-labelledby={headingId}>
                  <div className="pay-accounts__card-head">
                    <h4 id={headingId}>{heading}</h4>
                    <button
                      className={`pay-accounts__remove${isConfirming ? ' pay-accounts__remove--confirm' : ''}`}
                      onBlur={() => {
                        if (isConfirming) setConfirming(null)
                      }}
                      onClick={() => removeOne(draft)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={16} strokeWidth={1.75} />
                      <span>{isConfirming ? t('paymentAccounts.removeConfirm') : t('paymentAccounts.remove')}</span>
                      {!isConfirming && <span className="visually-hidden">{heading}</span>}
                    </button>
                  </div>
                  <div className="pay-accounts__fields">
                    {fieldsFor(draft.type).map((field) => {
                      const error = errors[field]
                      const isNumber = field === 'account_number'
                      const wallet = isWalletType(draft.type)
                      return (
                        <Field
                          dir={isNumber ? 'ltr' : 'auto'}
                          error={error === 'phone'
                            ? t('paymentAccounts.phoneInvalid')
                            : error === 'required'
                              ? t('paymentAccounts.required')
                              : undefined}
                          id={`${idPrefix}-${draft.key}-${field}`}
                          inputProps={{
                            autoComplete: field === 'account_title' ? 'name' : 'off',
                            inputMode: isNumber && wallet ? 'tel' : undefined,
                            maxLength: MAX_PAYMENT_FIELD_LENGTH,
                            onChange: (event) => updateDraft(draft.key, field, event.target.value),
                            placeholder: field === 'label'
                              ? t('paymentAccounts.fields.labelPlaceholder')
                              : isNumber && wallet
                                ? t('paymentAccounts.fields.phonePlaceholder')
                                : undefined,
                            required: true,
                            spellCheck: isNumber ? false : undefined,
                            value: draft[field],
                          }}
                          key={field}
                          label={t(fieldLabelKey(draft.type, field))}
                        />
                      )
                    })}
                  </div>
                </fieldset>
                {allowsMultiple(draft.type) && isLastOfType && !atLimit && (
                  <button className="link-button pay-accounts__add" onClick={() => addDraft(draft.type)} type="button">
                    <Plus aria-hidden="true" size={16} strokeWidth={1.75} />
                    <span>{t('paymentAccounts.addAnother', { type: typeLabel(draft.type) })}</span>
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {atLimit && <p className="pay-accounts__limit" role="status">{t('paymentAccounts.limit', { max: MAX_PAYMENT_ACCOUNTS })}</p>}
    </section>
  )
}

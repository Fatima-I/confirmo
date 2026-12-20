import { useState, type FormEvent } from 'react'
import { SaveRow, SettingsSection } from './SettingsSection.tsx'
import { PaymentTermsEditor } from '../PaymentTermsEditor.tsx'
import { useSaveState } from '../../hooks/useSaveState.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { sellerUpdateShop } from '../../lib/api.ts'
import { paymentAccountsOf } from '../../lib/paymentMethods.ts'
import {
  isPaymentTermsValid,
  paymentTermsFromShop,
  paymentTermsResult,
  type PaymentTermsValue,
} from '../../lib/paymentTerms.ts'
import type { SellerUpdateShopArgs } from '../../lib/types.ts'

function sameAccounts(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function PaymentSettings() {
  const t = useT()
  const { secret, shop, updateShop } = useSeller()
  const { reset, run, state } = useSaveState()
  const [terms, setTerms] = useState<PaymentTermsValue>(() => paymentTermsFromShop(shop))
  const [attempted, setAttempted] = useState(false)

  const valid = isPaymentTermsValid(terms)
  const result = paymentTermsResult(terms)
  const patch: SellerUpdateShopArgs['patch'] = {}
  if (result.pay_cod !== shop.pay_cod) patch.pay_cod = result.pay_cod
  if (result.pay_advance !== shop.pay_advance) patch.pay_advance = result.pay_advance
  if (result.pay_advance && result.advance_percent !== shop.advance_percent) patch.advance_percent = result.advance_percent
  if (!sameAccounts(result.payment.methods, paymentAccountsOf(shop.payment))) patch.payment = result.payment
  // Older shops still store flat keys; any payment save also writes the new `methods` shape.
  if (Object.keys(patch).length > 0 && !Array.isArray(shop.payment.methods)) patch.payment = result.payment
  const unchanged = Object.keys(patch).length === 0 && valid

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempted(true)
    if (!valid || unchanged) return
    await run(async () => {
      const next = await sellerUpdateShop({ secret, patch })
      updateShop(next)
      // With advance off the accounts are cleared on the server; keep them in the form in case advance goes back on.
      setTerms((current) => (next.pay_advance ? paymentTermsFromShop(next) : { ...paymentTermsFromShop(next), drafts: current.drafts }))
    })
  }

  return (
    <SettingsSection
      id="payment"
      intro={t('settings.paymentNote')}
      label={t('settings.paymentLabel')}
      title={t('settings.paymentTitle')}
    >
      <form className="settings-form" noValidate onSubmit={(event) => void submit(event)}>
        <PaymentTermsEditor
          idPrefix="settings-pay"
          onChange={(next) => {
            setTerms(next)
            reset()
          }}
          showErrors={attempted}
          value={terms}
        />
        <SaveRow
          invalidMessage={attempted && !valid ? t('settings.fixFields') : null}
          state={state}
          unchanged={unchanged}
        />
      </form>
    </SettingsSection>
  )
}

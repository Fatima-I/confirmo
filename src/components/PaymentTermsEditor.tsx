import { useState } from 'react'
import { Field } from './ui/Field.tsx'
import { Ltr } from './ui/Ltr.tsx'
import { Money } from './ui/Money.tsx'
import { Template } from './ui/Template.tsx'
import { PaymentMethodsEditor } from './PaymentMethodsEditor.tsx'
import { useT } from '../i18n/hooks.ts'
import {
  ADVANCE_PRESETS,
  advanceAmount,
  balanceAmount,
  isValidAdvancePercent,
  MAX_ADVANCE_PERCENT,
  MIN_ADVANCE_PERCENT,
} from '../lib/payment.ts'
import { advancePercentOf, type PaymentTermsValue } from '../lib/paymentTerms.ts'

const ADVANCE_EXAMPLE_TOTAL = 3000

interface PaymentTermsEditorProps {
  /** Prefix for element ids, so the setup form and settings never clash. */
  idPrefix: string
  value: PaymentTermsValue
  onChange: (value: PaymentTermsValue) => void
  /** Show inline errors (after the seller tried to save). */
  showErrors: boolean
}

/** Cash on delivery / advance switches, the advance percentage and the payment accounts. */
export function PaymentTermsEditor({ idPrefix, onChange, showErrors, value }: PaymentTermsEditorProps) {
  const t = useT()
  const [keepOneHint, setKeepOneHint] = useState(false)
  const advancePercent = advancePercentOf(value)
  const advancePercentValid = isValidAdvancePercent(advancePercent)
  const hintId = `${idPrefix}-keep-one`

  const toggle = (method: 'cod' | 'advance') => {
    const isOn = method === 'cod' ? value.payCod : value.payAdvance
    const otherOn = method === 'cod' ? value.payAdvance : value.payCod
    if (isOn && !otherOn) {
      setKeepOneHint(true)
      return
    }
    setKeepOneHint(false)
    onChange(method === 'cod' ? { ...value, payCod: !isOn } : { ...value, payAdvance: !isOn })
  }

  return (
    <div className="payment-terms">
      <fieldset className="pay-setup">
        <legend className="pay-setup__title">{t('newOrder.paymentSectionTitle')}</legend>
        <div className="pay-setup__cards">
          {([
            ['cod', value.payCod, 'newOrder.payCodTitle', 'newOrder.payCodDescription'],
            ['advance', value.payAdvance, 'newOrder.payAdvanceTitle', 'newOrder.payAdvanceDescription'],
          ] as const).map(([method, isOn, titleKey, descriptionKey]) => (
            <button
              aria-describedby={keepOneHint ? hintId : undefined}
              aria-pressed={isOn}
              className="pay-setup__card"
              key={method}
              onClick={() => toggle(method)}
              type="button"
            >
              <span className="pay-setup__card-copy">
                <span className="pay-setup__card-title">{t(titleKey)}</span>
                <span className="pay-setup__card-description">{t(descriptionKey)}</span>
              </span>
              <span className="switch" aria-hidden="true"><span /></span>
            </button>
          ))}
        </div>
        {keepOneHint && <p className="pay-setup__hint" id={hintId} role="status">{t('newOrder.payKeepOne')}</p>}

        {value.payAdvance && (
          <div className="pay-setup__advance">
            <fieldset className="pay-setup__segments-field">
              <legend>{t('newOrder.advanceAmountLabel')}</legend>
              <div className="pay-setup__segments">
                {[...ADVANCE_PRESETS, 'custom' as const].map((preset) => (
                  <label className="pay-setup__segment" key={preset}>
                    <input
                      checked={value.preset === preset}
                      name={`${idPrefix}-advance-percent`}
                      onChange={() => onChange({ ...value, preset })}
                      type="radio"
                      value={preset}
                    />
                    <span>
                      {preset === 'custom'
                        ? t('newOrder.customPercent')
                        : <Ltr>{t('newOrder.advancePercentOption', { percent: preset })}</Ltr>}
                      {preset === MAX_ADVANCE_PERCENT && <small>{t('newOrder.fullAdvance')}</small>}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            {value.preset === 'custom' && (
              <Field
                id={`${idPrefix}-custom-percent`}
                label={t('newOrder.customPercentLabel')}
                hint={t('newOrder.customPercentHint')}
                error={(showErrors || value.customPercent.trim()) && !advancePercentValid ? t('newOrder.customPercentError') : undefined}
                dir="ltr"
                inputProps={{
                  inputMode: 'numeric',
                  max: MAX_ADVANCE_PERCENT,
                  min: MIN_ADVANCE_PERCENT,
                  onChange: (event) => onChange({ ...value, customPercent: event.target.value }),
                  step: 1,
                  type: 'number',
                  value: value.customPercent,
                }}
              />
            )}
            {advancePercentValid && (
              <p className="pay-setup__example" aria-live="polite">
                <Template
                  text={t(advancePercent >= MAX_ADVANCE_PERCENT ? 'newOrder.advanceExampleFull' : 'newOrder.advanceExample')}
                  values={{
                    order: <Money amount={ADVANCE_EXAMPLE_TOTAL} />,
                    now: <Money amount={advanceAmount(ADVANCE_EXAMPLE_TOTAL, advancePercent)} />,
                    later: <Money amount={balanceAmount(ADVANCE_EXAMPLE_TOTAL, advancePercent)} />,
                  }}
                />
              </p>
            )}
          </div>
        )}
      </fieldset>

      {value.payAdvance && (
        <PaymentMethodsEditor
          drafts={value.drafts}
          idPrefix={`${idPrefix}-accounts`}
          onChange={(drafts) => onChange({ ...value, drafts })}
          showErrors={showErrors}
        />
      )}
    </div>
  )
}

import type { CSSProperties } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { SHOP_COLOURS } from '../../lib/shopOptions.ts'

interface ShopColourPickerProps {
  value: string
  onChange: (colour: string) => void
}

/** The six brand colour swatches used in shop setup and settings. */
export function ShopColourPicker({ onChange, value }: ShopColourPickerProps) {
  const t = useT()
  return (
    <fieldset className="shop-setup__colour-field">
      <legend>{t('newOrder.brandColour')}</legend>
      <div className="shop-setup__swatches" role="group" aria-label={t('newOrder.brandColour')}>
        {SHOP_COLOURS.map((colour) => (
          <button
            aria-label={t(colour.label)}
            aria-pressed={value.toLowerCase() === colour.value.toLowerCase()}
            className="shop-setup__swatch"
            key={colour.value}
            onClick={() => onChange(colour.value)}
            style={{ '--swatch-colour': colour.value } as CSSProperties}
            title={t(colour.label)}
            type="button"
          >
            <span aria-hidden="true" />
            <span>{t(colour.label)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

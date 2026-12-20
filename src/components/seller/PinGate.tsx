import { useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { LockKeyhole } from 'lucide-react'
import { Button } from '../ui/Button.tsx'
import { LanguageToggle } from '../ui/LanguageToggle.tsx'
import { Paper } from '../ui/Paper.tsx'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerVerifyPin } from '../../lib/api.ts'
import { shopTextColour } from '../../lib/color.ts'
import { isEmbedded } from '../../lib/embed.ts'
import { isValidPin, markPinUnlocked } from '../../lib/sellerSession.ts'
import type { ApiErrorCode } from '../../lib/types.ts'

interface PinGateProps {
  secret: string
  shopName: string
  shopColour: string
  onUnlocked: () => void
}

/** Full-screen PIN entry shown before a locked shop's pages. */
export function PinGate({ onUnlocked, secret, shopColour, shopName }: PinGateProps) {
  const t = useT()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<ApiErrorCode | 'format' | null>(null)
  const [checking, setChecking] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isValidPin(pin)) {
      setError('format')
      inputRef.current?.focus()
      return
    }
    setChecking(true)
    setError(null)
    try {
      const ok = await sellerVerifyPin({ secret, pin })
      if (ok !== true) throw new ApiError('pin_wrong', 'pin_wrong')
      markPinUnlocked(secret)
      onUnlocked()
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'unknown'
      setError(code)
      if (code === 'pin_wrong') setPin('')
      setChecking(false)
      window.requestAnimationFrame(() => inputRef.current?.focus())
    }
  }

  const errorText = error === 'format'
    ? t('pin.formatError')
    : error === 'pin_wrong'
      ? t('pin.wrong')
      : error
        ? t(`errors.${error}`)
        : null

  return (
    <div className="pin-gate">
      {!isEmbedded() && (
        <div className="pin-gate__top">
          <LanguageToggle />
        </div>
      )}
      <Paper className="pin-gate__paper" receipt>
        <LockKeyhole aria-hidden="true" className="pin-gate__icon" size={22} strokeWidth={1.75} />
        <p className="pin-gate__shop" style={{ color: shopTextColour(shopColour) }}>{shopName}</p>
        <h1 className="pin-gate__title">{t('pin.gateTitle')}</h1>
        <form className="pin-gate__form" noValidate onSubmit={(event) => void submit(event)}>
          <label className="field__label" htmlFor="pin-gate-input">{t('pin.enterLabel')}</label>
          <input
            aria-describedby={errorText ? 'pin-gate-error' : 'pin-gate-hint'}
            aria-invalid={Boolean(errorText)}
            autoComplete="off"
            autoFocus
            className="field__control pin-input"
            dir="ltr"
            id="pin-gate-input"
            inputMode="numeric"
            maxLength={8}
            onChange={(event) => {
              setPin(event.target.value.replace(/\D/g, '').slice(0, 8))
              setError(null)
            }}
            pattern="[0-9]*"
            ref={inputRef}
            type="password"
            value={pin}
          />
          <span className="field__hint" id="pin-gate-hint">{t('pin.digitsHint')}</span>
          {errorText && <p className="field__error" id="pin-gate-error" role="alert">{errorText}</p>}
          <Button className="pin-gate__submit" loading={checking} type="submit">{t('pin.unlock')}</Button>
        </form>
        <p className="pin-gate__honest">{t('pin.honest')}</p>
        {!isEmbedded() && <Link className="link-button pin-gate__other" to="/">{t('pin.useDifferentLink')}</Link>}
      </Paper>
    </div>
  )
}

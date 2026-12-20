import { useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { SettingsSection } from './SettingsSection.tsx'
import { Button } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { useToast } from '../ui/useToast.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerSetPin } from '../../lib/api.ts'
import { isValidPin, markPinUnlocked } from '../../lib/sellerSession.ts'
import type { ApiErrorCode } from '../../lib/types.ts'

type Mode = 'idle' | 'set' | 'remove'

function digitsOnly(value: string): string {
  return value.replace(/\D/g, '').slice(0, 8)
}

export function PinSettings() {
  const t = useT()
  const showToast = useToast()
  const { secret, shop, updateShop } = useSeller()
  const [mode, setMode] = useState<Mode>('idle')
  const [pin, setPin] = useState('')
  const [repeat, setRepeat] = useState('')
  const [attempted, setAttempted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiErrorCode | null>(null)

  const pinError = !isValidPin(pin) ? t('pin.formatError') : null
  const repeatError = !pinError && repeat !== pin ? t('pin.mismatch') : null

  const close = () => {
    setMode('idle')
    setPin('')
    setRepeat('')
    setAttempted(false)
    setError(null)
  }

  const save = async (nextPin: string | null) => {
    setBusy(true)
    setError(null)
    try {
      await sellerSetPin({ secret, pin: nextPin })
      if (nextPin) markPinUnlocked(secret)
      updateShop({ ...shop, has_pin: nextPin !== null })
      showToast(nextPin ? t('pin.setDone') : t('pin.removed'), 'success')
      close()
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'unknown')
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempted(true)
    if (pinError || repeatError) return
    void save(pin)
  }

  return (
    <SettingsSection
      id="pin"
      intro={t('pin.honest')}
      label={t('settings.pinLabel')}
      title={shop.has_pin ? t('settings.pinOnTitle') : t('settings.pinOffTitle')}
    >
      {mode === 'set' ? (
        <form className="settings-form" noValidate onSubmit={submit}>
          <Field
            dir="ltr"
            error={attempted ? pinError ?? undefined : undefined}
            hint={t('pin.digitsHint')}
            id="settings-pin"
            inputProps={{
              autoComplete: 'new-password',
              className: 'field__control pin-input',
              inputMode: 'numeric',
              maxLength: 8,
              onChange: (event) => setPin(digitsOnly(event.target.value)),
              pattern: '[0-9]*',
              type: 'password',
              value: pin,
            }}
            label={shop.has_pin ? t('pin.newLabel') : t('pin.chooseLabel')}
          />
          <Field
            dir="ltr"
            error={attempted ? repeatError ?? undefined : undefined}
            id="settings-pin-repeat"
            inputProps={{
              autoComplete: 'new-password',
              className: 'field__control pin-input',
              inputMode: 'numeric',
              maxLength: 8,
              onChange: (event) => setRepeat(digitsOnly(event.target.value)),
              pattern: '[0-9]*',
              type: 'password',
              value: repeat,
            }}
            label={t('pin.repeatLabel')}
          />
          {error && <p className="field__error" role="alert">{t(`errors.${error}`)}</p>}
          <div className="settings-confirm__actions">
            <Button disabled={busy} onClick={close} type="button" variant="secondary">{t('settings.cancel')}</Button>
            <Button loading={busy} type="submit">{shop.has_pin ? t('pin.saveChange') : t('pin.saveNew')}</Button>
          </div>
        </form>
      ) : mode === 'remove' ? (
        <div className="settings-confirm" role="group" aria-label={t('pin.remove')}>
          <p>{t('pin.removeConfirm')}</p>
          {error && <p className="field__error" role="alert">{t(`errors.${error}`)}</p>}
          <div className="settings-confirm__actions">
            <Button disabled={busy} onClick={close} variant="secondary">{t('pin.keep')}</Button>
            <Button loading={busy} onClick={() => void save(null)} variant="danger">{t('pin.removeNow')}</Button>
          </div>
        </div>
      ) : (
        <div className="settings-actions">
          <Button onClick={() => setMode('set')} variant={shop.has_pin ? 'secondary' : 'primary'}>
            <KeyRound aria-hidden="true" size={18} strokeWidth={1.75} />
            {shop.has_pin ? t('pin.change') : t('pin.set')}
          </Button>
          {shop.has_pin && <Button onClick={() => setMode('remove')} variant="ghost">{t('pin.remove')}</Button>}
        </div>
      )}
    </SettingsSection>
  )
}

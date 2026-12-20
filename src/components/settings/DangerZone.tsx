import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trash2 } from 'lucide-react'
import { Button } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerDeleteShop } from '../../lib/api.ts'
import { clearPinUnlocked, clearSellerSecret, getSellerSecret, setSellerLinkSaved } from '../../lib/sellerSession.ts'
import { removeSavedShop } from '../../lib/shopList.ts'
import type { ApiErrorCode } from '../../lib/types.ts'

/** Delete the shop and every order, after typing the shop name exactly. */
export function DangerZone() {
  const t = useT()
  const navigate = useNavigate()
  const { secret, shop } = useSeller()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const matches = typed === shop.name

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!matches) return
    setBusy(true)
    setError(null)
    try {
      await sellerDeleteShop({ secret })
      if (getSellerSecret() === secret) clearSellerSecret()
      removeSavedShop(secret)
      setSellerLinkSaved(secret, false)
      clearPinUnlocked()
      navigate('/', { replace: true })
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'unknown')
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="danger-title" className="settings-danger" id="danger" tabIndex={-1}>
      <p className="ledger-label settings-danger__label">{t('settings.dangerLabel')}</p>
      <h2 className="settings-card__title" id="danger-title">{t('settings.deleteTitle')}</h2>
      <p className="settings-card__intro">{t('settings.deleteDescription')}</p>
      {open ? (
        <form className="settings-form" noValidate onSubmit={(event) => void submit(event)}>
          <Field
            dir="auto"
            hint={t('settings.deleteTypeHint', { shop: shop.name })}
            id="settings-delete-name"
            inputProps={{
              autoComplete: 'off',
              onChange: (event) => setTyped(event.target.value),
              spellCheck: false,
              value: typed,
            }}
            label={t('settings.deleteTypeLabel')}
          />
          {error && <p className="field__error" role="alert">{t(`errors.${error}`)}</p>}
          <div className="settings-confirm__actions">
            <Button disabled={busy} onClick={() => {
              setOpen(false)
              setTyped('')
            }} type="button" variant="secondary">{t('settings.cancel')}</Button>
            <Button disabled={!matches} loading={busy} type="submit" variant="danger">
              <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
              {t('settings.deleteNow')}
            </Button>
          </div>
        </form>
      ) : (
        <Button onClick={() => setOpen(true)} variant="danger">
          <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
          {t('settings.deleteTitle')}
        </Button>
      )}
    </section>
  )
}

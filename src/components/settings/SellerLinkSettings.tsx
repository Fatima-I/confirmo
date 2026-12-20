import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, RotateCcw } from 'lucide-react'
import { SettingsSection } from './SettingsSection.tsx'
import { SellerLinkCard } from '../seller/SellerLinkCard.tsx'
import { Button } from '../ui/Button.tsx'
import { useToast } from '../ui/useToast.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerResetSecret } from '../../lib/api.ts'
import { copyText } from '../../lib/clipboard.ts'
import {
  getSellerSecret,
  isPinUnlocked,
  markPinUnlocked,
  sellerLinkFor,
  sellerPagePath,
  setSellerLinkSaved,
  setSellerSession,
} from '../../lib/sellerSession.ts'
import { replaceSavedShopSecret } from '../../lib/shopList.ts'
import type { ApiErrorCode } from '../../lib/types.ts'

/** Navigation state after a reset, so the new page can show the new link. */
export interface SettingsLocationState {
  resetLink?: boolean
}

function isSettingsState(value: unknown): value is SettingsLocationState {
  return typeof value === 'object' && value !== null
}

export function SellerLinkSettings() {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const showToast = useToast()
  const { linkSaved, secret, setLinkSaved, shop } = useSeller()
  const [confirming, setConfirming] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const justReset = isSettingsState(location.state) && location.state.resetLink === true

  const reset = async () => {
    setResetting(true)
    setError(null)
    try {
      const { secret: nextSecret } = await sellerResetSecret({ secret })
      const wasUnlocked = isPinUnlocked(secret)
      const wasCurrent = getSellerSecret() === secret || getSellerSecret() === null
      if (wasCurrent) setSellerSession(nextSecret, shop.name)
      replaceSavedShopSecret(secret, nextSecret, shop.name)
      setSellerLinkSaved(secret, false)
      if (wasUnlocked) markPinUnlocked(nextSecret)
      const state: SettingsLocationState = { resetLink: true }
      navigate(`${sellerPagePath(nextSecret, 'settings')}#seller-link`, { replace: true, state })
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'unknown')
      setResetting(false)
    }
  }

  const copyNew = async () => {
    const copied = await copyText(sellerLinkFor(secret))
    showToast(copied ? t('common.copied') : t('newOrder.copyFailed'), copied ? 'success' : 'error')
  }

  return (
    <SettingsSection
      id="seller-link"
      intro={t('settings.linkIntro')}
      label={t('settings.linkLabel')}
      title={t('settings.linkTitle')}
    >
      {justReset && (
        <div className="settings-new-link" role="status">
          <p className="settings-new-link__title">
            <Check aria-hidden="true" size={18} strokeWidth={1.75} />
            {t('settings.newLinkTitle')}
          </p>
          <p>{t('settings.newLinkDescription')}</p>
          <div className="copy-row">
            <input aria-label={t('newOrder.sellerLink')} className="field__control copy-row__input" dir="ltr" readOnly value={sellerLinkFor(secret)} />
            <Button onClick={() => void copyNew()} variant="primary">{t('common.copy')}</Button>
          </div>
        </div>
      )}

      <SellerLinkCard
        className="settings-link-card"
        onSavedChange={setLinkSaved}
        saved={linkSaved}
        secret={secret}
        whatsapp={shop.whatsapp}
      />

      <div className="settings-reset">
        <h3 className="settings-subtitle">{t('settings.resetTitle')}</h3>
        <p className="settings-card__intro">{t('settings.resetDescription')}</p>
        {confirming ? (
          <div className="settings-confirm" role="group" aria-label={t('settings.resetTitle')}>
            <p>{t('settings.resetConfirm')}</p>
            <div className="settings-confirm__actions">
              <Button disabled={resetting} onClick={() => setConfirming(false)} variant="secondary">{t('settings.keepLink')}</Button>
              <Button loading={resetting} onClick={() => void reset()} variant="danger">{t('settings.resetNow')}</Button>
            </div>
          </div>
        ) : (
          <Button onClick={() => setConfirming(true)} variant="secondary">
            <RotateCcw aria-hidden="true" size={18} strokeWidth={1.75} />
            {t('settings.resetLink')}
          </Button>
        )}
        {error && <p className="field__error" role="alert">{t(`errors.${error}`)}</p>}
      </div>
    </SettingsSection>
  )
}

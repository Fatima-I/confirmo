import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '../ui/Button.tsx'
import { Paper } from '../ui/Paper.tsx'
import { useToast } from '../ui/useToast.ts'
import { useT } from '../../i18n/hooks.ts'
import { copyText } from '../../lib/clipboard.ts'
import { sellerLinkFor, setSellerLinkSaved } from '../../lib/sellerSession.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'

interface SellerLinkCardProps {
  secret: string
  /** The shop's own WhatsApp number, to send the link to themselves. */
  whatsapp: string
  saved: boolean
  onSavedChange: (saved: boolean) => void
  className?: string
}

/** "Save your seller link" card: copy, send to own WhatsApp, QR code and an "I have saved it" checkbox. */
export function SellerLinkCard({ className = '', onSavedChange, saved, secret, whatsapp }: SellerLinkCardProps) {
  const t = useT()
  const showToast = useToast()
  const [storageFailed, setStorageFailed] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const sellerLink = sellerLinkFor(secret)
  const sellerWaLink = buildWaLink(whatsapp, sellerLink)

  const handleCopy = async () => {
    const copied = await copyText(sellerLink)
    setCopyFailed(!copied)
    if (copied) showToast(t('common.copied'), 'success')
  }

  const handleSaved = (nextSaved: boolean) => {
    if (!setSellerLinkSaved(secret, nextSaved)) {
      setStorageFailed(true)
      return
    }
    setStorageFailed(false)
    onSavedChange(nextSaved)
    if (nextSaved) showToast(t('newOrder.savedSellerLinkToast'), 'success')
  }

  return (
    <Paper className={`seller-link-card ${className}`.trim()}>
      <div className="seller-link-card__copy">
        <p className="eyebrow">{t('newOrder.sellerLink')}</p>
        <h2>{t('newOrder.saveSellerLinkTitle')}</h2>
        <p>{t('newOrder.saveSellerLinkDescription')}</p>
        <div className="copy-row">
          <input aria-label={t('newOrder.sellerLink')} className="field__control copy-row__input" dir="ltr" readOnly value={sellerLink} />
          <Button variant="secondary" onClick={() => void handleCopy()}>{t('common.copy')}</Button>
        </div>
        <div className="seller-link-card__actions">
          {sellerWaLink && (
            <a className="button button--secondary" href={sellerWaLink} rel="noreferrer" target="_blank">
              {t('newOrder.sendToMyWhatsApp')}
            </a>
          )}
          <label className="seller-link-card__saved">
            <input checked={saved} onChange={(event) => handleSaved(event.target.checked)} type="checkbox" />
            <span>{t('newOrder.savedSellerLink')}</span>
          </label>
        </div>
        {storageFailed && <p className="new-order__error" role="alert">{t('newOrder.sellerLinkStorageError')}</p>}
        {copyFailed && <p className="new-order__error" role="status">{t('newOrder.copyFailed')}</p>}
      </div>
      <div className="seller-link-card__qr" aria-label={t('newOrder.sellerLink')} role="img">
        <QRCodeSVG bgColor="#F4EDDC" fgColor="#1F1D18" includeMargin level="M" size={160} value={sellerLink} />
      </div>
    </Paper>
  )
}

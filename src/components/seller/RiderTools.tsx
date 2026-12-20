import { useState } from 'react'
import { Bike, Printer } from 'lucide-react'
import { MessageEditor } from './MessageEditor.tsx'
import { Button } from '../ui/Button.tsx'
import { useToast } from '../ui/useToast.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import type { TranslationKey } from '../../i18n/types.ts'
import { ApiError, sellerCreateRiderLink } from '../../lib/api.ts'
import { copyText } from '../../lib/clipboard.ts'
import { riderLinkFor, slipPagePath } from '../../lib/sellerSession.ts'
import type { MessageLanguage } from '../../lib/sellerMessages.ts'
import type { ApiErrorCode } from '../../lib/types.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'

const MESSAGE_KEYS: Record<MessageLanguage, TranslationKey> = {
  en: 'sellerBoard.rider.messageEn',
  ur: 'sellerBoard.rider.messageUr',
  roman: 'sellerBoard.rider.messageRoman',
}

interface RiderToolsProps {
  orderId: string
  code: string
}

/** Rider link and parcel slip, for orders that are accepted or out for delivery. */
export function RiderTools({ code, orderId }: RiderToolsProps) {
  const t = useT()
  const showToast = useToast()
  const { secret, shop } = useSeller()
  const [link, setLink] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const [language, setLanguage] = useState<MessageLanguage>(shop.language === 'ur' ? 'ur' : 'en')
  const [draft, setDraft] = useState<string | null>(null)

  const createLink = async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await sellerCreateRiderLink({ secret, order_id: orderId })
      setLink(riderLinkFor(result.token))
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.code : 'unknown')
    } finally {
      setLoading(false)
    }
  }

  const openSlip = () => {
    window.open(slipPagePath(secret, orderId), '_blank', 'noopener')
  }

  const template = link ? t(MESSAGE_KEYS[language], { code, shop: shop.name, link }) : ''
  const message = draft ?? template
  const waLink = message.trim() ? buildWaLink(null, message) : null

  const copy = async (text: string, success: string) => {
    const copied = await copyText(text)
    showToast(copied ? success : t('sellerBoard.detail.copyFailed'), copied ? 'success' : 'error')
  }

  return (
    <section className="order-detail__section rider-tools" aria-labelledby="detail-rider">
      <h3 id="detail-rider">{t('sellerBoard.rider.title')}</h3>
      <p className="order-detail__muted">{t('sellerBoard.rider.hint')}</p>

      {link ? (
        <div className="rider-tools__link">
          <label className="field__label" htmlFor="rider-link">{t('sellerBoard.rider.linkLabel')}</label>
          <div className="copy-row">
            <input className="field__control copy-row__input" dir="ltr" id="rider-link" readOnly value={link} />
            <Button variant="secondary" onClick={() => void copy(link, t('common.copied'))}>{t('common.copy')}</Button>
          </div>
          <MessageEditor
            draft={draft}
            id="rider-message"
            label={t('sellerBoard.rider.messageLabel')}
            language={language}
            onDraftChange={setDraft}
            onLanguageChange={(next) => {
              setLanguage(next)
              setDraft(null)
            }}
            template={template}
          />
          <div className="order-detail__button-row">
            {waLink && (
              <a className="button button--primary" href={waLink} rel="noopener noreferrer" target="_blank">
                {t('sellerBoard.rider.sendWhatsApp')}
              </a>
            )}
            <Button variant="secondary" onClick={() => void copy(message, t('newOrder.messageCopied'))}>
              {t('newOrder.copyMessage')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="order-detail__button-row">
          <Button loading={loading} onClick={() => void createLink()} variant="secondary">
            <Bike aria-hidden="true" size={18} strokeWidth={1.75} />
            {t('sellerBoard.rider.create')}
          </Button>
          <Button onClick={openSlip} variant="secondary">
            <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
            {t('sellerBoard.rider.printSlip')}
          </Button>
        </div>
      )}
      {link && (
        <Button className="rider-tools__slip" onClick={openSlip} variant="ghost">
          <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
          {t('sellerBoard.rider.printSlip')}
        </Button>
      )}
      {error && <p className="order-detail__error" role="alert">{t(`errors.${error}`)}</p>}
    </section>
  )
}

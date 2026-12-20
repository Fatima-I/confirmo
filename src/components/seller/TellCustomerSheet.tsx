import { useState } from 'react'
import { Button } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { useT } from '../../i18n/hooks.ts'
import {
  buildCustomerMessage,
  defaultMessageLanguage,
  formatMessageAmount,
  type CustomerMessageKind,
  type MessageLanguage,
} from '../../lib/sellerMessages.ts'
import { customerLinkFor } from '../../lib/sellerSession.ts'
import { isValidPkPhone } from '../../lib/phone.ts'
import type { Lang } from '../../lib/types.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'

export interface TellCustomerTarget {
  kind: CustomerMessageKind
  orderId: string
  code: string
  customerName: string | null
  customerPhone: string | null
  total: number
  lang: Lang
  courier?: string | null
  tracking?: string | null
}

interface TellCustomerSheetProps {
  target: TellCustomerTarget
  shopName: string
  onClose: () => void
}

export function TellCustomerSheet({ onClose, shopName, target }: TellCustomerSheetProps) {
  const t = useT()
  const [language, setLanguage] = useState<MessageLanguage>(defaultMessageLanguage(target.lang))
  const hasPhone = Boolean(target.customerPhone && isValidPkPhone(target.customerPhone))
  const message = buildCustomerMessage(t, {
    kind: target.kind,
    language,
    customer: target.customerName,
    shop: shopName,
    code: target.code,
    total: formatMessageAmount(target.total, t('common.rupees')),
    link: customerLinkFor(target.orderId),
    courier: target.courier,
    tracking: target.tracking,
  })
  const waLink = buildWaLink(hasPhone ? target.customerPhone : null, message)

  return (
    <Sheet className="tell-sheet" labelledBy="tell-sheet-title" onClose={onClose} variant="dialog">
      <div className="tell-sheet__head">
        <h2 id="tell-sheet-title">{t('sellerBoard.tell.title')}</h2>
      </div>
      <Field
        as="select"
        id="tell-sheet-language"
        label={t('sellerBoard.tell.language')}
        inputProps={{
          onChange: (event) => setLanguage(event.target.value as MessageLanguage),
          value: language,
        }}
      >
        <option value="en">{t('sellerBoard.tell.english')}</option>
        <option value="ur">{t('sellerBoard.tell.urdu')}</option>
        <option value="roman">{t('sellerBoard.tell.roman')}</option>
      </Field>
      <textarea
        aria-label={t('sellerBoard.tell.preview')}
        className="field__control tell-sheet__preview"
        dir={language === 'ur' ? 'rtl' : 'ltr'}
        readOnly
        value={message}
      />
      {!hasPhone && <p className="tell-sheet__note">{t('sellerBoard.tell.noPhone')}</p>}
      <div className="tell-sheet__actions">
        {waLink && (
          <a className="button button--primary" href={waLink} onClick={onClose} rel="noreferrer" target="_blank">
            {t('sellerBoard.tell.send')}
          </a>
        )}
        <Button variant="ghost" onClick={onClose}>{t('sellerBoard.tell.skip')}</Button>
      </div>
    </Sheet>
  )
}

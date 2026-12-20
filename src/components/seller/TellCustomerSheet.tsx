import { useState } from 'react'
import { Button } from '../ui/Button.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { useToast } from '../ui/useToast.ts'
import { MessageEditor } from './MessageEditor.tsx'
import { useT } from '../../i18n/hooks.ts'
import { setAutoWhatsApp } from '../../lib/autoWhatsApp.ts'
import { copyText } from '../../lib/clipboard.ts'
import { isValidPkPhone } from '../../lib/phone.ts'
import {
  buildTargetMessage,
  defaultMessageLanguage,
  type MessageLanguage,
  type TellCustomerTarget,
} from '../../lib/sellerMessages.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'

interface TellCustomerSheetProps {
  target: TellCustomerTarget
  shopName: string
  /** Offer "Don't ask again" (only for messages sent after a status change). */
  offerAutoOpen: boolean
  onAutoOpenEnabled: () => void
  onClose: () => void
}

export function TellCustomerSheet({ offerAutoOpen, onAutoOpenEnabled, onClose, shopName, target }: TellCustomerSheetProps) {
  const t = useT()
  const showToast = useToast()
  const [language, setLanguage] = useState<MessageLanguage>(defaultMessageLanguage(target.lang))
  const [draft, setDraft] = useState<string | null>(null)
  const [dontAsk, setDontAsk] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const hasPhone = Boolean(target.customerPhone && isValidPkPhone(target.customerPhone))
  const template = buildTargetMessage(t, target, shopName, language)
  const message = draft ?? template
  const waLink = message.trim() ? buildWaLink(hasPhone ? target.customerPhone : null, message) : null

  const finish = () => {
    if (offerAutoOpen && dontAsk && setAutoWhatsApp(true)) onAutoOpenEnabled()
    onClose()
  }

  const copyMessage = async () => {
    const copied = await copyText(message)
    setCopyFailed(!copied)
    if (copied) showToast(t('newOrder.messageCopied'))
  }

  return (
    <Sheet className="tell-sheet" labelledBy="tell-sheet-title" onClose={onClose} variant="dialog">
      <div className="tell-sheet__head">
        <h2 id="tell-sheet-title">{t('sellerBoard.tell.title')}</h2>
      </div>
      <MessageEditor
        draft={draft}
        id="tell-sheet-message"
        label={t('sellerBoard.tell.preview')}
        language={language}
        onDraftChange={setDraft}
        onLanguageChange={(next) => {
          setLanguage(next)
          setDraft(null)
        }}
        template={template}
      />
      {!hasPhone && <p className="tell-sheet__note">{t('sellerBoard.tell.noPhone')}</p>}
      {offerAutoOpen && (
        <label className="check-row tell-sheet__dont-ask">
          <input checked={dontAsk} onChange={(event) => setDontAsk(event.target.checked)} type="checkbox" />
          <span>{t('sellerBoard.tell.dontAsk')}</span>
        </label>
      )}
      {copyFailed && <p className="new-order__error" role="status">{t('newOrder.copyFailed')}</p>}
      <div className="tell-sheet__actions">
        {waLink && (
          <a className="button button--primary" href={waLink} onClick={finish} rel="noreferrer" target="_blank">
            {t('sellerBoard.tell.send')}
          </a>
        )}
        <Button variant="secondary" onClick={() => void copyMessage()}>{t('newOrder.copyMessage')}</Button>
        <Button variant="ghost" onClick={finish}>{t('sellerBoard.tell.skip')}</Button>
      </div>
    </Sheet>
  )
}

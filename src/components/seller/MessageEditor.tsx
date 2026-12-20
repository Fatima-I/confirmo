import { RotateCcw } from 'lucide-react'
import { Field } from '../ui/Field.tsx'
import { useT } from '../../i18n/hooks.ts'
import type { MessageLanguage } from '../../lib/sellerMessages.ts'

interface MessageEditorProps {
  /** Prefix for element ids. */
  id: string
  label: string
  language: MessageLanguage
  /** Called when the seller picks another language; the parent drops any edit so the text regenerates. */
  onLanguageChange: (language: MessageLanguage) => void
  /** The generated message for the current language. */
  template: string
  /** The seller's edited text, or null while they have not changed it. */
  draft: string | null
  onDraftChange: (draft: string | null) => void
}

/** Language picker plus an editable message that can always be reset to the template. */
export function MessageEditor({ draft, id, label, language, onDraftChange, onLanguageChange, template }: MessageEditorProps) {
  const t = useT()
  const text = draft ?? template
  const edited = draft !== null && draft !== template
  const textId = `${id}-text`

  return (
    <div className="message-editor">
      <Field
        as="select"
        id={`${id}-language`}
        label={t('messageEditor.language')}
        inputProps={{
          onChange: (event) => onLanguageChange(event.target.value as MessageLanguage),
          value: language,
        }}
      >
        <option value="en">{t('messageEditor.english')}</option>
        <option value="ur">{t('messageEditor.urdu')}</option>
        <option value="roman">{t('messageEditor.roman')}</option>
      </Field>
      <div className="message-editor__text">
        <div className="message-editor__head">
          <label className="field__label" htmlFor={textId}>{label}</label>
          {edited && <span className="message-editor__edited">{t('messageEditor.edited')}</span>}
        </div>
        <textarea
          aria-describedby={`${id}-hint`}
          className="field__control message-editor__textarea"
          dir={language === 'ur' ? 'rtl' : 'ltr'}
          id={textId}
          maxLength={4000}
          onChange={(event) => onDraftChange(event.target.value)}
          rows={6}
          value={text}
        />
        <div className="message-editor__foot">
          <span className="field__hint" id={`${id}-hint`}>{t('messageEditor.hint')}</span>
          {edited && (
            <button className="link-button" onClick={() => onDraftChange(null)} type="button">
              <RotateCcw aria-hidden="true" size={16} strokeWidth={1.75} />
              <span>{t('messageEditor.reset')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

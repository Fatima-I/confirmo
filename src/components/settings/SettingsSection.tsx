import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '../ui/Button.tsx'
import { Paper } from '../ui/Paper.tsx'
import { useT } from '../../i18n/hooks.ts'
import type { SaveState } from '../../hooks/useSaveState.ts'

interface SettingsSectionProps {
  id: string
  label: string
  title: string
  intro?: string
  className?: string
  children: ReactNode
}

/** One paper card on the settings page, with a mono section label. */
export function SettingsSection({ children, className = '', id, intro, label, title }: SettingsSectionProps) {
  return (
    <Paper aria-labelledby={`${id}-title`} className={`settings-card ${className}`.trim()} id={id} tabIndex={-1}>
      <p className="ledger-label">{label}</p>
      <h2 className="settings-card__title" id={`${id}-title`}>{title}</h2>
      {intro && <p className="settings-card__intro">{intro}</p>}
      {children}
    </Paper>
  )
}

interface SaveRowProps {
  state: SaveState
  /** True when nothing changed, so there is nothing to save. */
  unchanged: boolean
  /** Error from client-side checks, shown before any request. */
  invalidMessage?: string | null
}

/** Save button with a "Saved" confirmation and a mapped error message. */
export function SaveRow({ invalidMessage, state, unchanged }: SaveRowProps) {
  const t = useT()
  return (
    <div className="settings-save">
      <Button disabled={unchanged && state.status !== 'saving'} loading={state.status === 'saving'} type="submit">
        {t('settings.save')}
      </Button>
      <p className="settings-save__status" aria-live="polite">
        {state.status === 'saved' && unchanged && (
          <span className="settings-save__saved">
            <Check aria-hidden="true" size={18} strokeWidth={1.75} />
            {t('settings.saved')}
          </span>
        )}
        {state.status === 'error' && <span className="field__error">{t(`errors.${state.code}`)}</span>}
        {state.status !== 'error' && invalidMessage && <span className="field__error">{invalidMessage}</span>}
        {state.status === 'idle' && unchanged && !invalidMessage && (
          <span className="settings-save__hint">{t('settings.noChanges')}</span>
        )}
      </p>
    </div>
  )
}

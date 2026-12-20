import { useState } from 'react'
import { SettingsSection } from './SettingsSection.tsx'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { playChime, unlockChime } from '../../lib/chime.ts'

interface SwitchRowProps {
  id: string
  label: string
  checked: boolean
  hint?: string
  onChange: (checked: boolean) => void
}

function SwitchRow({ checked, hint, id, label, onChange }: SwitchRowProps) {
  const t = useT()
  return (
    <div className="settings-switch">
      <button
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        aria-labelledby={`${id}-label`}
        className="settings-switch__button"
        onClick={() => onChange(!checked)}
        role="switch"
        type="button"
      >
        <span className="settings-switch__copy">
          <span id={`${id}-label`}>{label}</span>
          <span className="settings-switch__state">{checked ? t('settings.on') : t('settings.off')}</span>
        </span>
        <span className="switch" aria-hidden="true"><span /></span>
      </button>
      {hint && <p className="settings-switch__hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}

/** Device settings that save straight to this browser. */
export function NotificationSettings() {
  const t = useT()
  const { autoWhatsApp, muted, setAutoWhatsApp, setMuted } = useSeller()
  const [storeFailed, setStoreFailed] = useState(false)

  return (
    <SettingsSection
      id="notifications"
      intro={t('settings.notificationsIntro')}
      label={t('settings.notificationsLabel')}
      title={t('settings.notificationsTitle')}
    >
      <div className="settings-form">
        <SwitchRow
          checked={!muted}
          id="settings-chime"
          label={t('settings.chime')}
          onChange={(on) => {
            setMuted(!on)
            if (on) {
              unlockChime()
              playChime()
            }
          }}
        />
        <SwitchRow
          checked={autoWhatsApp}
          hint={t('sellerBoard.menu.autoWhatsAppHint')}
          id="settings-auto-wa"
          label={t('sellerBoard.menu.autoWhatsApp')}
          onChange={(on) => setStoreFailed(!setAutoWhatsApp(on))}
        />
        {storeFailed && <p className="field__error" role="alert">{t('sellerBoard.menu.saveFailed')}</p>}
      </div>
    </SettingsSection>
  )
}

import { useState } from 'react'
import { SettingsSection } from './SettingsSection.tsx'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { playChime, unlockChime } from '../../lib/chime.ts'
import { disable, enable, isEnabled, isSupported, permission } from '../../lib/notify.ts'

interface SwitchRowProps {
  id: string
  label: string
  checked: boolean
  hint?: string
  disabled?: boolean
  onChange: (checked: boolean) => void
}

function SwitchRow({ checked, disabled = false, hint, id, label, onChange }: SwitchRowProps) {
  const t = useT()
  return (
    <div className="settings-switch">
      <button
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        aria-labelledby={`${id}-label`}
        className="settings-switch__button"
        disabled={disabled}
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
  const [browserOn, setBrowserOn] = useState(isEnabled)
  const [browserBlocked, setBrowserBlocked] = useState(() => permission() === 'denied')
  const [enabling, setEnabling] = useState(false)

  const toggleBrowser = (on: boolean) => {
    if (!on) {
      disable()
      setBrowserOn(false)
      return
    }
    setEnabling(true)
    void enable().then((result) => {
      setBrowserOn(result === 'granted')
      setBrowserBlocked(result === 'denied')
    }).finally(() => setEnabling(false))
  }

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
        {isSupported() && (
          <SwitchRow
            checked={browserOn}
            disabled={enabling}
            hint={t('notifications.settingHint')}
            id="settings-browser-notify"
            label={t('notifications.settingLabel')}
            onChange={toggleBrowser}
          />
        )}
        {isSupported() && browserBlocked && !browserOn && (
          <p className="field__error" role="status">{t('notifications.blocked')}</p>
        )}
      </div>
    </SettingsSection>
  )
}

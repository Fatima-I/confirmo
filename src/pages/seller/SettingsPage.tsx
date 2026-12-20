import { useEffect } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { DangerZone } from '../../components/settings/DangerZone.tsx'
import { NotificationSettings } from '../../components/settings/NotificationSettings.tsx'
import { PaymentSettings } from '../../components/settings/PaymentSettings.tsx'
import { PinSettings } from '../../components/settings/PinSettings.tsx'
import { SellerLinkSettings } from '../../components/settings/SellerLinkSettings.tsx'
import { SettingsSection } from '../../components/settings/SettingsSection.tsx'
import { ShopSettings } from '../../components/settings/ShopSettings.tsx'
import { SavedShopsList } from '../../components/seller/ShopSwitcher.tsx'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { isEmbedded } from '../../lib/embed.ts'
import { sellerPagePath } from '../../lib/sellerSession.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'

/** /s/:secret/settings. The /demo frame has no settings (no link reset, delete or PIN), so it goes to the board. */
export function SettingsPage() {
  const t = useT()
  const { secret, shop, unseen } = useSeller()
  usePageTitle(t('pageTitles.settings', { shop: shop.name }), { count: unseen })
  if (isEmbedded()) return <Navigate replace to={sellerPagePath(secret)} />
  return <SettingsContent />
}

/** One left-aligned column of paper cards. */
function SettingsContent() {
  const t = useT()
  const { hash } = useLocation()
  const { secret, shop } = useSeller()

  // The sidebar's "Save your seller link" opens #seller-link; scroll there once the page is drawn.
  useEffect(() => {
    if (!hash) return
    const id = decodeURIComponent(hash.slice(1))
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(id)
      if (!target) return
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
      target.focus({ preventScroll: true })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [hash])

  return (
    <div className="seller-page settings-page">
      <div className="seller-page__head">
        <div>
          <h1 className="seller-page__title">{t('settings.title')}</h1>
          <p className="seller-page__subtitle">{t('settings.subtitle')}</p>
        </div>
      </div>

      <div className="settings-stack">
        <SettingsSection
          className="settings-card--phone-only"
          id="my-shops"
          label={t('shops.label')}
          title={t('shops.title')}
        >
          <SavedShopsList currentName={shop.name} currentSecret={secret} />
        </SettingsSection>
        <SellerLinkSettings />
        <ShopSettings />
        <PaymentSettings />
        <NotificationSettings />
        <PinSettings />
        <DangerZone />
      </div>
    </div>
  )
}

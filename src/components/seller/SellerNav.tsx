import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Check, ClipboardList, Link2, Plus, Settings, Volume2, VolumeX } from 'lucide-react'
import { NotificationBell } from './NotificationBell.tsx'
import { LanguageToggle } from '../ui/LanguageToggle.tsx'
import { ShopSwitcher } from './ShopSwitcher.tsx'
import { BRAND_NAME } from '../../config/brand.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { readableTextOn, shopAccentColour } from '../../lib/color.ts'
import { unlockChime } from '../../lib/chime.ts'
import { isEmbedded } from '../../lib/embed.ts'
import { sellerPagePath } from '../../lib/sellerSession.ts'

function navClass({ isActive }: { isActive: boolean }): string {
  return `seller-nav-item${isActive ? ' is-active' : ''}`
}

function tabClass({ isActive }: { isActive: boolean }): string {
  return `seller-tab${isActive ? ' is-active' : ''}`
}

/** Desktop sidebar ("ledger spine"), phone top header and phone bottom bar. */
export function SellerNav() {
  const t = useT()
  const navigate = useNavigate()
  const { linkSaved, muted, needsAction, secret, setMuted, shop } = useSeller()
  const ordersPath = sellerPagePath(secret)
  const newPath = sellerPagePath(secret, 'new')
  const settingsPath = sellerPagePath(secret, 'settings')
  const count = needsAction > 0 ? String(Math.min(needsAction, 99)).padStart(2, '0') : null
  const accent = shopAccentColour(shop.color)
  // Inside the /demo frame: no shop switching, settings, saved-link reminders or links out of the order flow.
  const embedded = isEmbedded()

  const toggleChime = () => {
    const next = !muted
    setMuted(next)
    if (!next) unlockChime()
  }

  const countBadge = count && (
    <span className="nav-count">
      <span aria-hidden="true">{count}</span>
      <span className="visually-hidden">{t('sellerNav.needsAction', { count: needsAction })}</span>
    </span>
  )
  const settingsDot = !embedded && !linkSaved && (
    <span className="nav-dot">
      <span className="visually-hidden">{t('sellerNav.linkWaiting')}</span>
    </span>
  )
  const chimeLabel = muted ? t('sellerNav.chimeOff') : t('sellerNav.chimeOn')

  return (
    <>
      <aside className="seller-sidebar" aria-label={t('sellerNav.label')}>
        {!embedded && <Link className="seller-sidebar__wordmark" to="/">{BRAND_NAME}</Link>}
        <div className="seller-sidebar__shop-row">
          {embedded ? (
            <p className="seller-sidebar__shop">
              <span aria-hidden="true" className="shop-mark" style={{ background: accent }} />
              <span className="shop-switcher__name" dir="auto">{shop.name}</span>
            </p>
          ) : (
            <ShopSwitcher secret={secret} shopColour={shop.color} shopName={shop.name} />
          )}
          <NotificationBell className="seller-sidebar__bell" />
        </div>

        <p className="ledger-label seller-sidebar__section">{t('sellerNav.section')}</p>
        <nav aria-label={t('sellerNav.main')}>
          <ul className="seller-sidebar__items">
            <li>
              <NavLink className={navClass} end to={ordersPath}>
                <ClipboardList aria-hidden="true" size={18} strokeWidth={1.75} />
                <span className="seller-nav-item__label">{t('sellerNav.orders')}</span>
                {countBadge}
              </NavLink>
            </li>
            <li>
              <NavLink className={navClass} to={newPath}>
                <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
                <span className="seller-nav-item__label">{t('sellerNav.newOrder')}</span>
              </NavLink>
            </li>
            {!embedded && (
              <li>
                <NavLink className={navClass} to={settingsPath}>
                  <Settings aria-hidden="true" size={18} strokeWidth={1.75} />
                  <span className="seller-nav-item__label">{t('sellerNav.settings')}</span>
                  {settingsDot}
                </NavLink>
              </li>
            )}
          </ul>
        </nav>

        <div className="seller-sidebar__foot">
          <p className="ledger-label">{t('sellerNav.thisDevice')}</p>
          <button aria-pressed={!muted} className="seller-sidebar__tool" onClick={toggleChime} type="button">
            {muted
              ? <VolumeX aria-hidden="true" size={18} strokeWidth={1.75} />
              : <Volume2 aria-hidden="true" size={18} strokeWidth={1.75} />}
            <span>{chimeLabel}</span>
          </button>
          {!embedded && <LanguageToggle />}
          {!embedded && (
            <button
              className={`seller-sidebar__tool seller-sidebar__link-status${linkSaved ? '' : ' is-waiting'}`}
              onClick={() => navigate(`${settingsPath}#seller-link`)}
              type="button"
            >
              {linkSaved
                ? <Check aria-hidden="true" size={18} strokeWidth={1.75} />
                : <Link2 aria-hidden="true" size={18} strokeWidth={1.75} />}
              <span>{linkSaved ? t('sellerNav.linkSaved') : t('sellerNav.saveLink')}</span>
            </button>
          )}
        </div>
      </aside>

      <header className="seller-topbar">
        <span
          aria-hidden="true"
          className="seller-topbar__mark"
          style={{ background: accent, color: readableTextOn(accent) }}
        >
          {Array.from(shop.name.trim())[0]?.toLocaleUpperCase() ?? ''}
        </span>
        <span className="seller-topbar__name" dir="auto">{shop.name}</span>
        <button
          aria-label={muted ? t('sellerNav.turnChimeOn') : t('sellerNav.turnChimeOff')}
          aria-pressed={!muted}
          className="icon-button"
          onClick={toggleChime}
          title={chimeLabel}
          type="button"
        >
          {muted
            ? <VolumeX aria-hidden="true" size={18} strokeWidth={1.75} />
            : <Volume2 aria-hidden="true" size={18} strokeWidth={1.75} />}
        </button>
        <NotificationBell className="seller-topbar__bell" />
        {!embedded && <LanguageToggle />}
      </header>

      <nav className="seller-bottom-bar" aria-label={t('sellerNav.main')}>
        <NavLink className={tabClass} end to={ordersPath}>
          <span className="seller-tab__icon">
            <ClipboardList aria-hidden="true" size={18} strokeWidth={1.75} />
            {countBadge}
          </span>
          <span>{t('sellerNav.orders')}</span>
        </NavLink>
        <NavLink className={({ isActive }) => `seller-tab seller-tab--new${isActive ? ' is-active' : ''}`} to={newPath}>
          <Plus aria-hidden="true" size={20} strokeWidth={1.75} />
          <span>{t('sellerNav.newOrder')}</span>
        </NavLink>
        {!embedded && (
          <NavLink className={tabClass} to={settingsPath}>
            <span className="seller-tab__icon">
              <Settings aria-hidden="true" size={18} strokeWidth={1.75} />
              {settingsDot}
            </span>
            <span>{t('sellerNav.settings')}</span>
          </NavLink>
        )}
      </nav>
    </>
  )
}

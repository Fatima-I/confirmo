import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ChevronDown, Plus } from 'lucide-react'
import { useT } from '../../i18n/hooks.ts'
import { shopAccentColour } from '../../lib/color.ts'
import { sellerPagePath } from '../../lib/sellerSession.ts'
import { getSavedShops } from '../../lib/shopList.ts'

interface SavedShopsListProps {
  currentSecret: string
  currentName: string
  onNavigate?: () => void
}

/** Shops remembered on this device, the current one marked, plus "Add another shop". */
export function SavedShopsList({ currentName, currentSecret, onNavigate }: SavedShopsListProps) {
  const t = useT()
  const saved = getSavedShops()
  const shops = saved.some((shop) => shop.secret === currentSecret)
    ? saved
    : [{ name: currentName, secret: currentSecret }, ...saved]

  return (
    <div className="saved-shops">
      <ul className="saved-shops__list">
        {shops.map((shop) => {
          const current = shop.secret === currentSecret
          return (
            <li key={shop.secret}>
              <Link
                aria-current={current ? 'true' : undefined}
                className={`saved-shops__row${current ? ' is-current' : ''}`}
                onClick={onNavigate}
                to={sellerPagePath(shop.secret)}
              >
                <span className="saved-shops__name" dir="auto">{current ? currentName : shop.name}</span>
                {current && (
                  <span className="saved-shops__current">
                    <Check aria-hidden="true" size={16} strokeWidth={1.75} />
                    <span>{t('shops.current')}</span>
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
      <Link className="link-button saved-shops__add" onClick={onNavigate} to="/new?new=1">
        <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
        <span>{t('shops.addAnother')}</span>
      </Link>
      <p className="saved-shops__honest">{t('shops.honest')}</p>
    </div>
  )
}

interface ShopSwitcherProps {
  secret: string
  shopName: string
  shopColour: string
}

/** The shop name at the top of the sidebar; opens the list of shops on this device. */
export function ShopSwitcher({ secret, shopColour, shopName }: ShopSwitcherProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelId = `${useId()}-shops`

  useEffect(() => {
    if (!open) return
    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div
      className="shop-switcher"
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      ref={rootRef}
    >
      <button
        aria-controls={panelId}
        aria-expanded={open}
        className="shop-switcher__button"
        onClick={() => setOpen(!open)}
        ref={buttonRef}
        type="button"
      >
        <span aria-hidden="true" className="shop-mark" style={{ background: shopAccentColour(shopColour) }} />
        <span className="shop-switcher__name" dir="auto">{shopName}</span>
        <ChevronDown aria-hidden="true" size={18} strokeWidth={1.75} />
        <span className="visually-hidden">{t('shops.switch')}</span>
      </button>
      {open && (
        <div className="shop-switcher__panel" id={panelId}>
          <p className="ledger-label">{t('shops.title')}</p>
          <SavedShopsList currentName={shopName} currentSecret={secret} onNavigate={() => setOpen(false)} />
        </div>
      )}
    </div>
  )
}

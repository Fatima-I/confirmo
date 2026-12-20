import { isEmbedded } from './embed.ts'
import { upsertSavedShop } from './shopList.ts'

const SELLER_SECRET_KEY = 'confirmo.seller'

export function getSellerSecret(): string | null {
  try {
    return window.localStorage.getItem(SELLER_SECRET_KEY)
  } catch {
    return null
  }
}

export function setSellerSecret(secret: string): boolean {
  // The /demo frames work from the secret in the URL only; nothing about the shop is remembered.
  if (isEmbedded()) return false
  try {
    window.localStorage.setItem(SELLER_SECRET_KEY, secret)
    return true
  } catch {
    return false
  }
}

export function clearSellerSecret(): boolean {
  if (isEmbedded()) return false
  try {
    window.localStorage.removeItem(SELLER_SECRET_KEY)
    return true
  } catch {
    return false
  }
}

const sellerLinkSavedKey = (secret: string) => `confirmo.seller-link-saved:${secret}`

export function isSellerLinkSaved(secret: string): boolean {
  try {
    return window.localStorage.getItem(sellerLinkSavedKey(secret)) === 'true'
  } catch {
    return false
  }
}

/** Returns false when the browser refuses to store the flag. */
export function setSellerLinkSaved(secret: string, saved: boolean): boolean {
  if (isEmbedded()) return false
  try {
    if (saved) window.localStorage.setItem(sellerLinkSavedKey(secret), 'true')
    else window.localStorage.removeItem(sellerLinkSavedKey(secret))
    return true
  } catch {
    return false
  }
}

export function sellerLinkFor(secret: string): string {
  return `${window.location.origin}/s/${encodeURIComponent(secret)}`
}

export function customerLinkFor(orderId: string): string {
  return `${window.location.origin}/o/${encodeURIComponent(orderId)}`
}

/** Saves the current seller key and remembers the shop in this device's shop list. */
export function setSellerSession(secret: string, shopName: string): boolean {
  const stored = setSellerSecret(secret)
  upsertSavedShop({ name: shopName, secret })
  return stored
}

export function riderLinkFor(token: string): string {
  return `${window.location.origin}/r/${encodeURIComponent(token)}`
}

/** The printable A6 parcel slip of one order. */
export function slipPagePath(secret: string, orderId: string): string {
  return `/s/${encodeURIComponent(secret)}/slip/${encodeURIComponent(orderId)}`
}

export function sellerPagePath(secret: string, page: '' | 'new' | 'settings' = ''): string {
  const base = `/s/${encodeURIComponent(secret)}`
  return page ? `${base}/${page}` : base
}

const PIN_OK_KEY = 'confirmo.pinok'
const PIN_OK_FOR_KEY = 'confirmo.pinok.for'

/**
 * The PIN screen is passed once per browser session. The shop it was passed for is stored too,
 * so unlocking one shop never unlocks another shop on the same device.
 */
export function isPinUnlocked(secret: string): boolean {
  try {
    return window.sessionStorage.getItem(PIN_OK_KEY) === '1'
      && window.sessionStorage.getItem(PIN_OK_FOR_KEY) === secret
  } catch {
    return false
  }
}

export function markPinUnlocked(secret: string): void {
  if (isEmbedded()) return
  try {
    window.sessionStorage.setItem(PIN_OK_KEY, '1')
    window.sessionStorage.setItem(PIN_OK_FOR_KEY, secret)
  } catch {
    // Without session storage the PIN is asked again on the next load, which is safe.
  }
}

export function clearPinUnlocked(): void {
  try {
    window.sessionStorage.removeItem(PIN_OK_KEY)
    window.sessionStorage.removeItem(PIN_OK_FOR_KEY)
  } catch {
    // Nothing stored.
  }
}

const LINK_BANNER_HIDDEN_KEY = 'confirmo.linkBannerHidden'

/** "Hide for now" on the save-link banner lasts for this browser session only. */
export function isLinkBannerHidden(): boolean {
  try {
    return window.sessionStorage.getItem(LINK_BANNER_HIDDEN_KEY) === '1'
  } catch {
    return false
  }
}

export function hideLinkBannerForSession(): void {
  if (isEmbedded()) return
  try {
    window.sessionStorage.setItem(LINK_BANNER_HIDDEN_KEY, '1')
  } catch {
    // The banner then simply stays hidden until this page reloads.
  }
}

/** A screen-lock PIN is 4 to 8 digits. */
export function isValidPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin)
}

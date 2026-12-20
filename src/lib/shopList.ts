import { isEmbedded } from './embed.ts'

const SHOP_LIST_KEY = 'confirmo.shops'
export const MAX_SAVED_SHOPS = 10

export interface SavedShop {
  name: string
  secret: string
}

function isSavedShop(value: unknown): value is SavedShop {
  return typeof value === 'object'
    && value !== null
    && typeof (value as SavedShop).name === 'string'
    && typeof (value as SavedShop).secret === 'string'
    && (value as SavedShop).secret.length > 0
}

/** Shops remembered on this device, most recently used first. Never throws. */
export function getSavedShops(): SavedShop[] {
  try {
    const raw = window.localStorage.getItem(SHOP_LIST_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    return parsed.filter(isSavedShop).filter((shop) => {
      if (seen.has(shop.secret)) return false
      seen.add(shop.secret)
      return true
    }).slice(0, MAX_SAVED_SHOPS)
  } catch {
    return []
  }
}

function writeShops(shops: SavedShop[]): boolean {
  // Embedded demo frames never add their shop to this device's list.
  if (isEmbedded()) return false
  try {
    window.localStorage.setItem(SHOP_LIST_KEY, JSON.stringify(shops.slice(0, MAX_SAVED_SHOPS)))
    return true
  } catch {
    return false
  }
}

/** Adds the shop (or updates its name) and moves it to the top of the list. */
export function upsertSavedShop(shop: SavedShop): boolean {
  const others = getSavedShops().filter((saved) => saved.secret !== shop.secret)
  return writeShops([{ name: shop.name, secret: shop.secret }, ...others])
}

export function removeSavedShop(secret: string): boolean {
  return writeShops(getSavedShops().filter((saved) => saved.secret !== secret))
}

/** After a link reset the old secret no longer works; keep the entry but swap its secret. */
export function replaceSavedShopSecret(oldSecret: string, newSecret: string, name: string): boolean {
  const shops = getSavedShops().filter((saved) => saved.secret !== oldSecret && saved.secret !== newSecret)
  return writeShops([{ name, secret: newSecret }, ...shops])
}

export function savedShopName(secret: string | null): string | null {
  if (!secret) return null
  return getSavedShops().find((saved) => saved.secret === secret)?.name ?? null
}

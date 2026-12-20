const SELLER_SECRET_KEY = 'confirmo.seller'

export function getSellerSecret(): string | null {
  try {
    return window.localStorage.getItem(SELLER_SECRET_KEY)
  } catch {
    return null
  }
}

export function setSellerSecret(secret: string): boolean {
  try {
    window.localStorage.setItem(SELLER_SECRET_KEY, secret)
    return true
  } catch {
    return false
  }
}

export function clearSellerSecret(): boolean {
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

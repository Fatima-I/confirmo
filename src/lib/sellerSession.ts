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

/** "Read up to" timestamps kept on this device, for the notification centre and the customer's updates. */
const CHANGE_EVENT = 'confirmo:seen-change'

/** The stored time in milliseconds, or null when there is none or storage is unavailable. */
export function readSeen(key: string): number | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return null
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export function writeSeen(key: string, time: number): void {
  try {
    window.localStorage.setItem(key, String(Math.round(time)))
  } catch {
    // Storage unavailable: the marker still applies until the page reloads (see useSeenMarker).
  }
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { key, time } }))
}

/** Calls back when any marker changes in this tab or another one. */
export function subscribeSeen(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

export const sellerSeenKey = (shopId: string) => `confirmo.notifSeen.${shopId}`
export const customerSeenKey = (orderId: string) => `confirmo.updatesSeen.${orderId}`

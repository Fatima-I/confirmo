/** Message the seller frame sends the demo page to show an order on the phone frame. */
export const DEMO_MESSAGE_SOURCE = 'confirmo-demo'

export interface OpenOrderMessage {
  source: typeof DEMO_MESSAGE_SOURCE
  type: 'open-order'
  orderId: string
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export function isOpenOrderMessage(value: unknown): value is OpenOrderMessage {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Partial<OpenOrderMessage>
  return message.source === DEMO_MESSAGE_SOURCE && message.type === 'open-order' && isUuid(message.orderId)
}

function detectEmbedded(): boolean {
  if (typeof window === 'undefined') return false
  let framed: boolean
  try {
    framed = window.self !== window.top
  } catch {
    // A cross-origin parent throws on access, which still means we are inside a frame.
    framed = true
  }
  if (!framed) return false
  try {
    return new URLSearchParams(window.location.search).get('embed') === '1'
  } catch {
    return false
  }
}

/**
 * Decided once, when the page first loads. Links inside a framed page drop the ?embed=1
 * query, so the answer must not change when the frame navigates on to another screen.
 */
const embedded = detectEmbedded()

/** True only inside a frame whose first URL carried ?embed=1 (the /demo page). */
export function isEmbedded(): boolean {
  return embedded
}

/** Asks the demo page (the parent window) to show this order on the phone frame. */
export function postOpenOrder(orderId: string): void {
  if (!embedded) return
  const message: OpenOrderMessage = { source: DEMO_MESSAGE_SOURCE, type: 'open-order', orderId }
  try {
    window.parent.postMessage(message, window.location.origin)
  } catch {
    // The demo page is gone; nothing to tell.
  }
}

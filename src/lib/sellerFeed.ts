import type { SellerOrder } from './types.ts'

export type FeedKind = 'needsOk' | 'confirmed' | 'cancelled' | 'expired' | 'refused' | 'unreachable' | 'delivered'

export interface FeedEntry {
  /** Stable per order and kind. */
  id: string
  orderId: string
  code: string
  customerName: string | null
  kind: FeedKind
  at: string
  time: number
}

export const FEED_LIMIT = 50
/** Before the first "Mark all as read", anything older than this counts as read. */
export const FIRST_VISIT_WINDOW_MS = 24 * 60 * 60 * 1000

const STATUS_KINDS: Partial<Record<SellerOrder['status'], FeedKind>> = {
  cancelled: 'cancelled',
  expired: 'expired',
  refused: 'refused',
  unreachable: 'unreachable',
  delivered: 'delivered',
}

function entry(order: SellerOrder, kind: FeedKind, at: string): FeedEntry | null {
  const time = new Date(at).getTime()
  if (!Number.isFinite(time)) return null
  return { id: `${order.id}:${kind}`, orderId: order.id, code: order.code, customerName: order.customer_name, kind, at, time }
}

/**
 * What happened to the shop's orders, derived from the order list itself: customer
 * confirmations and the outcomes the seller did not cause (dispatch and accept are left out).
 * Newest first, at most FEED_LIMIT entries.
 */
export function buildSellerFeed(orders: readonly SellerOrder[]): FeedEntry[] {
  const entries: FeedEntry[] = []
  for (const order of orders) {
    if (order.confirmed_at) {
      const waitingForOk = order.status === 'confirmed' && !order.accepted_at
      const confirmed = entry(order, waitingForOk ? 'needsOk' : 'confirmed', order.confirmed_at)
      if (confirmed) entries.push(confirmed)
    }
    const statusKind = STATUS_KINDS[order.status]
    if (statusKind) {
      const outcome = entry(order, statusKind, order.updated_at)
      if (outcome) entries.push(outcome)
    }
  }
  return entries.sort((a, b) => b.time - a.time).slice(0, FEED_LIMIT)
}

/** The time up to which entries count as read: the stored marker, or 24 hours before the first visit. */
export function readThreshold(seen: number | null, firstVisitAt: number): number {
  return seen ?? firstVisitAt - FIRST_VISIT_WINDOW_MS
}

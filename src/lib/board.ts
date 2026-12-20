import type { OrderStatus, SellerOrder } from './types.ts'

export const BOARD_COLUMNS = ['waiting', 'confirmed', 'dispatched', 'delivered', 'closed'] as const
export type BoardColumn = (typeof BOARD_COLUMNS)[number]

export function columnOf(status: OrderStatus): BoardColumn {
  switch (status) {
    case 'waiting':
      return 'waiting'
    case 'confirmed':
      return 'confirmed'
    case 'dispatched':
    case 'unreachable':
      return 'dispatched'
    case 'delivered':
      return 'delivered'
    case 'cancelled':
    case 'expired':
    case 'refused':
      return 'closed'
  }
}

export function groupByColumn(orders: SellerOrder[]): Record<BoardColumn, SellerOrder[]> {
  const groups: Record<BoardColumn, SellerOrder[]> = {
    waiting: [],
    confirmed: [],
    dispatched: [],
    delivered: [],
    closed: [],
  }
  for (const order of orders) groups[columnOf(order.status)].push(order)
  // Orders still waiting for the seller's OK come first; the sort is stable, so each half keeps its order.
  groups.confirmed.sort((first, second) => Number(needsSellerOk(second)) - Number(needsSellerOk(first)))
  return groups
}

/** A customer confirmed this order and the seller has not accepted it yet. */
export function needsSellerOk(order: Pick<SellerOrder, 'status' | 'accepted_at'>): boolean {
  return order.status === 'confirmed' && order.accepted_at === null
}

/** Orders that need the seller: confirmed but not accepted, plus deliveries where the rider could not reach the customer. */
export function countNeedsAction(orders: readonly SellerOrder[]): number {
  return orders.filter((order) => needsSellerOk(order) || order.status === 'unreachable').length
}

/** Filter chips of the desktop list view, in display order. */
export const LIST_FILTERS = ['all', 'needsOk', 'waiting', 'confirmed', 'dispatched', 'delivered', 'closed'] as const
export type ListFilter = (typeof LIST_FILTERS)[number]

export function matchesListFilter(order: SellerOrder, filter: ListFilter): boolean {
  if (filter === 'all') return true
  if (filter === 'needsOk') return needsSellerOk(order)
  return columnOf(order.status) === filter
}

export function countByListFilter(orders: readonly SellerOrder[]): Record<ListFilter, number> {
  const counts = Object.fromEntries(LIST_FILTERS.map((filter) => [filter, 0])) as Record<ListFilter, number>
  for (const order of orders) {
    for (const filter of LIST_FILTERS) {
      if (matchesListFilter(order, filter)) counts[filter] += 1
    }
  }
  return counts
}

/** Newest order first. */
export function newestFirst(orders: readonly SellerOrder[]): SellerOrder[] {
  return [...orders].sort((first, second) => new Date(second.created_at).getTime() - new Date(first.created_at).getTime())
}

export type ExpiryCountdown =
  | { unit: 'days' | 'hours' | 'minutes'; count: number }
  | { unit: 'soon' }

export function expiryCountdown(expiresAt: string, now: number): ExpiryCountdown {
  const minutes = Math.floor((new Date(expiresAt).getTime() - now) / 60_000)
  if (minutes < 1) return { unit: 'soon' }
  if (minutes < 60) return { unit: 'minutes', count: minutes }
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return { unit: 'hours', count: hours }
  return { unit: 'days', count: Math.floor(hours / 24) }
}

export function itemCount(order: Pick<SellerOrder, 'items'>): number {
  return order.items.reduce((sum, item) => sum + item.quantity, 0)
}

/**
 * Filters the board on this device: order code, customer name, phone (digits, any format),
 * city and item names. Case is ignored.
 */
export function filterOrders(orders: readonly SellerOrder[], query: string): SellerOrder[] {
  const needle = query.trim().toLocaleLowerCase()
  if (!needle) return [...orders]
  const digits = needle.replace(/\D/g, '')
  return orders.filter((order) => {
    const text = [
      order.code,
      order.customer_name,
      order.city,
      ...order.items.map((item) => `${item.name} ${item.option ?? ''}`),
    ].filter(Boolean).join(' ').toLocaleLowerCase()
    if (text.includes(needle)) return true
    if (digits.length >= 3 && order.customer_phone) {
      const phone = order.customer_phone.replace(/\D/g, '')
      // Match 0300…, 92300… and 300… spellings of the same number.
      const local = phone.replace(/^92/, '0')
      const query = digits.replace(/^92/, '0')
      return local.includes(query) || local.slice(1).includes(query)
    }
    return false
  })
}

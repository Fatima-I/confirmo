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
  return groups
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

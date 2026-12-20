import { parseOrderLine } from './parseOrder.ts'
import type { SellerOrder } from './types.ts'

export const MAX_RECENT_ITEMS = 12

export interface RecentItem {
  key: string
  name: string
  option: string | null
  unitPrice: number
  /** Text that parseOrderLine reads back as exactly this item, quantity 1. */
  segment: string
}

function capitaliseFirstLetter(value: string): string {
  return value.replace(/^(\s*[\p{L}])/u, (letter) => letter.toLocaleUpperCase())
}

function parsesBackTo(segment: string, name: string, option: string | null, unitPrice: number): boolean {
  const parsed = parseOrderLine(segment)
  const item = parsed.items[0]
  return Boolean(
    item
    && parsed.items.length === 1
    && parsed.flagged.length === 0
    && parsed.deliveryFee === 0
    && parsed.discount === 0
    && item.quantity === 1
    && item.name === name
    && item.option === option
    && item.unitPrice === unitPrice,
  )
}

/**
 * Writes an item the way a seller would type it ("Printed kurti M 1750"), falling back to
 * "(option)" and a "1x" prefix when the plain form would be read differently. Returns null
 * when no form reads back exactly, for example a name with a number in the middle.
 */
export function itemSegment(name: string, option: string | null, unitPrice: number): string | null {
  const cleanName = capitaliseFirstLetter(name.replace(/\s+/gu, ' ').trim())
  const cleanOption = option?.replace(/\s+/gu, ' ').trim() || null
  if (!cleanName || !Number.isSafeInteger(unitPrice) || unitPrice < 0) return null

  const bodies = cleanOption
    ? [`${cleanName} ${cleanOption}`, `${cleanName} (${cleanOption})`]
    : [cleanName]
  for (const body of bodies) {
    for (const prefix of ['', '1x ']) {
      const segment = `${prefix}${body} ${unitPrice}`
      if (parsesBackTo(segment, cleanName, cleanOption, unitPrice)) return segment
    }
  }
  return null
}

/**
 * Up to 12 items from past orders, one per name + option + unit price (name compared without
 * case), most often ordered first, then most recently ordered.
 */
export function buildRecentItems(orders: readonly SellerOrder[], limit = MAX_RECENT_ITEMS): RecentItem[] {
  const seen = new Map<string, { item: RecentItem; count: number; lastSeen: number }>()

  for (const order of orders) {
    const orderedAt = Date.parse(order.created_at) || 0
    for (const line of order.items ?? []) {
      const option = line.option?.trim() || null
      const key = `${line.name.trim().toLocaleLowerCase()}\u0000${(option ?? '').toLocaleLowerCase()}\u0000${line.unit_price}`
      const existing = seen.get(key)
      if (existing) {
        existing.count += 1
        existing.lastSeen = Math.max(existing.lastSeen, orderedAt)
        continue
      }
      const segment = itemSegment(line.name, option, line.unit_price)
      if (!segment) continue
      seen.set(key, {
        item: {
          key,
          name: capitaliseFirstLetter(line.name.replace(/\s+/gu, ' ').trim()),
          option,
          unitPrice: line.unit_price,
          segment,
        },
        count: 1,
        lastSeen: orderedAt,
      })
    }
  }

  return [...seen.values()]
    .sort((a, b) => b.count - a.count || b.lastSeen - a.lastSeen)
    .slice(0, limit)
    .map(({ item }) => item)
}

/** Adds a segment to the order line, separated by ", " when there is text already. */
export function appendSegment(orderLine: string, segment: string): string {
  const trimmed = orderLine.replace(/\s+$/u, '')
  if (!trimmed) return segment
  return /[,;]$/u.test(trimmed) ? `${trimmed} ${segment}` : `${trimmed}, ${segment}`
}

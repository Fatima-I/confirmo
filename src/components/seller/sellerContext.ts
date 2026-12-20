import { createContext } from 'react'
import type { ApiErrorCode, SellerOrder, Shop, TodayStats } from '../../lib/types.ts'

export interface SellerContextValue {
  secret: string
  shop: Shop
  /** Replace the shop after a successful update (settings). */
  updateShop: (shop: Shop) => void
  /** Every order of the shop, newest first; null until the first load finishes. */
  orders: SellerOrder[] | null
  stats: TodayStats | null
  ordersError: ApiErrorCode | null
  ordersLoading: boolean
  lastUpdated: Date | null
  reload: () => Promise<void>
  /** Orders that were just confirmed by a customer, briefly highlighted on the board. */
  highlighted: ReadonlySet<string>
  /** Confirmed orders not yet dispatched plus orders whose customer is not answering. */
  needsAction: number
  /** Customer confirmations that arrived while the tab was in the background. */
  unseen: number
  muted: boolean
  setMuted: (muted: boolean) => void
  autoWhatsApp: boolean
  /** Returns false when the browser could not store the setting. */
  setAutoWhatsApp: (on: boolean) => boolean
  linkSaved: boolean
  setLinkSaved: (saved: boolean) => void
}

export const SellerContext = createContext<SellerContextValue | null>(null)

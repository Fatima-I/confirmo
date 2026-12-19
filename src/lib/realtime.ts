import type { RealtimeChannel } from '@supabase/supabase-js'
import { getSupabaseClient } from './supabase.ts'

export type RealtimeStatus = 'SUBSCRIBED' | 'TIMED_OUT' | 'CLOSED' | 'CHANNEL_ERROR'
export type SignalCallback = () => void
export type StatusCallback = (status: RealtimeStatus) => void

function subscribe(
  name: string,
  filter: { column: 'order_id' | 'shop_id'; value: string },
  callback: SignalCallback,
  onStatus?: StatusCallback,
): () => void {
  const client = getSupabaseClient()
  const channel: RealtimeChannel = client
    .channel(name)
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'order_signals',
      filter: `${filter.column}=eq.${filter.value}`,
    }, callback)
    .subscribe((status) => onStatus?.(status))

  return () => {
    void client.removeChannel(channel)
  }
}

export function subscribeOrder(
  orderId: string,
  callback: SignalCallback,
  onStatus?: StatusCallback,
): () => void {
  return subscribe(`order-signal:${orderId}`, { column: 'order_id', value: orderId }, callback, onStatus)
}

export function subscribeShop(
  shopId: string,
  callback: SignalCallback,
  onStatus?: StatusCallback,
): () => void {
  return subscribe(`shop-signals:${shopId}`, { column: 'shop_id', value: shopId }, callback, onStatus)
}

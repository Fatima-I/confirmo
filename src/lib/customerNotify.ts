import { translate } from '../i18n/translate.ts'
import { findCourier } from './couriers.ts'
import type { NotifyOptions } from './notify.ts'
import type { OrderStatus, PublicOrder } from './types.ts'

export interface SeenOrderState {
  status: OrderStatus
  accepted: boolean
}

/**
 * The customer-voice notification for a change between two loads of the same order, in the
 * order's own language. Null when nothing worth telling the customer happened.
 */
export function customerNotificationFor(
  previous: SeenOrderState,
  order: PublicOrder,
  orderId: string,
): NotifyOptions | null {
  const lang = order.lang
  const shop = order.shop.name
  const code = order.code
  const url = `/o/${encodeURIComponent(orderId)}`
  const tag = `order-${orderId}`
  const open = translate(lang, 'notifications.customerOpen')

  if (order.status !== previous.status) {
    if (order.status === 'dispatched') {
      const event = [...order.events]
        .sort((first, second) => new Date(second.created_at).getTime() - new Date(first.created_at).getTime())
        .find((candidate) => candidate.status === 'dispatched')
      const courier = event?.courier ? findCourier(event.courier) : undefined
      const courierName = courier ? translate(lang, courier.label) : event?.courier ?? null
      const tracking = event?.tracking_number ?? null
      const body = courierName && tracking
        ? translate(lang, 'notifications.customerTracking', { courier: courierName, tracking })
        : courierName
          ? translate(lang, 'notifications.customerCourier', { courier: courierName })
          : tracking
            ? translate(lang, 'notifications.customerTrackingOnly', { tracking })
            : open
      return { title: translate(lang, 'notifications.customerDispatched', { shop, code }), body, url, tag }
    }
    if (order.status === 'delivered') {
      return { title: translate(lang, 'notifications.customerDelivered', { shop, code }), body: open, url, tag }
    }
    if (order.status === 'cancelled') {
      return { title: translate(lang, 'notifications.customerCancelled', { shop, code }), body: open, url, tag }
    }
  }

  if (order.status === 'confirmed' && order.accepted && !previous.accepted) {
    return { title: translate(lang, 'notifications.customerAccepted', { shop, code }), body: open, url, tag }
  }
  return null
}

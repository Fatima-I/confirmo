import type { TranslationKey } from '../i18n/types.ts'

export interface Courier {
  id: string
  label: TranslationKey
  website: string | null
}

export const COURIERS: readonly Courier[] = [
  { id: 'TCS', label: 'customerOrder.courierNames.tcs', website: 'https://www.tcsexpress.com/' },
  { id: 'Leopards', label: 'customerOrder.courierNames.leopards', website: 'https://leopardscourier.com/' },
  { id: 'M&P', label: 'customerOrder.courierNames.mp', website: 'https://www.mulphilog.com/' },
  { id: 'Call Courier', label: 'customerOrder.courierNames.callCourier', website: 'https://callcourier.com.pk/' },
  { id: 'PostEx', label: 'customerOrder.courierNames.postEx', website: 'https://postex.pk/' },
  { id: 'Trax', label: 'customerOrder.courierNames.trax', website: 'https://trax.pk/' },
  { id: 'Other', label: 'customerOrder.courierNames.other', website: null },
]

export function findCourier(name: string | null): Courier | undefined {
  const normalizedName = name?.trim().toLocaleLowerCase()
  return COURIERS.find((courier) => courier.id.toLocaleLowerCase() === normalizedName)
}

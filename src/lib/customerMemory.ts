import { normalizePkPhone } from './phone.ts'

/**
 * The customer's own details, kept on this device only so the next order link is quicker.
 * Never the location pin, the payment screenshot or the consent.
 */
export interface CustomerMemory {
  name: string
  phone: string
  city: string
  area: string
  address: string
  landmark: string
}

export type CustomerMemoryField = keyof CustomerMemory

const STORAGE_KEY = 'confirmo.customer'
const MAX_LENGTH = 300
const FIELDS: readonly CustomerMemoryField[] = ['name', 'phone', 'city', 'area', 'address', 'landmark']

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, MAX_LENGTH) : ''
}

/** The saved details, or null when there are none or they cannot be read. */
export function loadCustomerMemory(): CustomerMemory | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    const record = parsed as Record<string, unknown>
    const memory: CustomerMemory = {
      name: cleanText(record.name),
      phone: normalizePkPhone(cleanText(record.phone)) ?? '',
      city: cleanText(record.city),
      area: cleanText(record.area),
      address: cleanText(record.address),
      landmark: cleanText(record.landmark),
    }
    return FIELDS.some((field) => memory[field]) ? memory : null
  } catch {
    return null
  }
}

/** Saves the details after a confirmed order. Storage errors are ignored: this is only a convenience. */
export function saveCustomerMemory(details: CustomerMemory): void {
  const memory: CustomerMemory = {
    name: cleanText(details.name),
    phone: normalizePkPhone(details.phone) ?? '',
    city: cleanText(details.city),
    area: cleanText(details.area),
    address: cleanText(details.address),
    landmark: cleanText(details.landmark),
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(memory))
  } catch {
    // Private mode or full storage: the next order simply starts empty.
  }
}

export function clearCustomerMemory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Nothing more can be done when storage is unavailable.
  }
}

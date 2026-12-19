import { toWhatsAppNumber } from './phone.ts'

export function buildWaLink(number: string | null, text: string): string | null {
  const normalized = number ? toWhatsAppNumber(number) : null
  if (!normalized) return null
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`
}

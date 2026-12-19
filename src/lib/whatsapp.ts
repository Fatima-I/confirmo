import { toWhatsAppNumber } from './phone.ts'

export function buildWaLink(number: string | null, text: string): string | null {
  const encodedText = encodeURIComponent(text)
  if (!number) return `https://wa.me/?text=${encodedText}`

  const normalized = number ? toWhatsAppNumber(number) : null
  if (!normalized) return null
  return `https://wa.me/${normalized}?text=${encodedText}`
}

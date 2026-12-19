const PAKISTANI_MOBILE = /^03\d{9}$/

export function normalizePkPhone(phone: string): string | null {
  let digits = phone.replace(/\D/g, '')

  if (digits.startsWith('0092')) digits = digits.slice(4)
  else if (digits.startsWith('92')) digits = digits.slice(2)

  if (digits.length === 10 && digits.startsWith('3')) digits = `0${digits}`
  else if (digits.length === 11 && digits.startsWith('3')) digits = `0${digits}`

  return PAKISTANI_MOBILE.test(digits) ? digits : null
}

export function isValidPkPhone(phone: string): boolean {
  return normalizePkPhone(phone) !== null
}

export function formatPkPhone(phone: string): string {
  const normalized = normalizePkPhone(phone)
  return normalized ? `${normalized.slice(0, 4)}-${normalized.slice(4)}` : phone
}

export function toWhatsAppNumber(phone: string | null): string | null {
  const normalized = phone ? normalizePkPhone(phone) : null
  return normalized ? `92${normalized.slice(1)}` : null
}

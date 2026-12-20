const AUTO_WHATSAPP_KEY = 'confirmo.autoWa'

/** When on, a status change opens WhatsApp straight away instead of asking first. */
export function isAutoWhatsAppOn(): boolean {
  try {
    return window.localStorage.getItem(AUTO_WHATSAPP_KEY) === '1'
  } catch {
    return false
  }
}

export function setAutoWhatsApp(on: boolean): boolean {
  try {
    if (on) window.localStorage.setItem(AUTO_WHATSAPP_KEY, '1')
    else window.localStorage.removeItem(AUTO_WHATSAPP_KEY)
    return true
  } catch {
    return false
  }
}

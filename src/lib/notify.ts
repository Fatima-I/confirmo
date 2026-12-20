import { isEmbedded } from './embed.ts'

const NOTIFY_KEY = 'confirmo.notify'
const SERVICE_WORKER_URL = '/sw.js'
const ICON_URL = '/favicon.svg'

export type NotifyPermission = NotificationPermission | 'unsupported'
export type EnableResult = NotificationPermission | 'unsupported' | 'failed'

export interface NotifyOptions {
  title: string
  body: string
  /** Page to open when the notification is clicked: a path on this site or a full URL. */
  url: string
  /** Notifications with the same tag replace each other instead of piling up. */
  tag: string
}

/**
 * Browser notifications need both the Notification API and service workers (Android Chrome only
 * shows them through a service worker). The /demo frames never use them.
 */
export function isSupported(): boolean {
  try {
    return !isEmbedded()
      && typeof window !== 'undefined'
      && 'Notification' in window
      && 'serviceWorker' in navigator
      && window.isSecureContext
  } catch {
    return false
  }
}

export function permission(): NotifyPermission {
  if (!isSupported()) return 'unsupported'
  try {
    return Notification.permission
  } catch {
    return 'unsupported'
  }
}

function readFlag(): string | null {
  try {
    return window.localStorage.getItem(NOTIFY_KEY)
  } catch {
    return null
  }
}

function writeFlag(value: '1' | '0'): void {
  try {
    window.localStorage.setItem(NOTIFY_KEY, value)
  } catch {
    // Without storage notifications simply stay off after a reload.
  }
}

/** True once the person was asked on this device: turned on, turned off or dismissed the prompt. */
export function wasAsked(): boolean {
  return readFlag() !== null
}

/** Remembers "not now" so the prompt row on the orders page does not come back. */
export function dismissPrompt(): void {
  if (readFlag() === null) writeFlag('0')
}

export function isEnabled(): boolean {
  return readFlag() === '1' && permission() === 'granted'
}

/**
 * Turns notifications on. Call it straight from a click: the permission request must belong to
 * the user's gesture, so it starts in the same tick as the service worker registration.
 */
export async function enable(): Promise<EnableResult> {
  if (!isSupported()) return 'unsupported'
  try {
    const registering = navigator.serviceWorker.register(SERVICE_WORKER_URL).catch(() => null)
    const asked = Notification.requestPermission()
    const [result] = await Promise.all([asked, registering])
    if (result === 'granted') writeFlag('1')
    return result
  } catch {
    return 'failed'
  }
}

export function disable(): void {
  writeFlag('0')
}

async function show({ body, tag, title, url }: NotifyOptions): Promise<void> {
  const target = new URL(url, window.location.origin).href
  const options: NotificationOptions = { body, tag, icon: ICON_URL, data: { url: target } }
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (registration) {
      await registration.showNotification(title, options)
      return
    }
  } catch {
    // Fall through to a page notification.
  }
  try {
    const notification = new Notification(title, options)
    notification.onclick = () => {
      window.focus()
      if (window.location.href !== target) window.location.assign(target)
      notification.close()
    }
  } catch {
    // Some browsers (Android Chrome) only allow service worker notifications; nothing else to do.
  }
}

/** Shows a notification only while this page is hidden; the visible page uses toasts instead. */
export function notify(options: NotifyOptions): void {
  try {
    if (!document.hidden || !isEnabled()) return
    void show(options)
  } catch {
    // Notifications are a nice extra; never let them break the page.
  }
}

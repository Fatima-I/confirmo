import { createContext } from 'react'

/** success and info close after 4 seconds, error after 8. */
export type ToastTone = 'success' | 'info' | 'error'

export interface ToastContextValue {
  showToast: (text: string, tone?: ToastTone) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

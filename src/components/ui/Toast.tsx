import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { ToastContext, type ToastContextValue, type ToastTone } from './ToastContext.ts'

const MAX_TOASTS = 3
const MERGE_WINDOW_MS = 2000
const DURATION_MS: Record<ToastTone, number> = { success: 4000, info: 4000, error: 8000 }

interface ToastMessage {
  id: number
  text: string
  tone: ToastTone
  shownAt: number
  /** Bumped when the same text is shown again, which restarts the timer. */
  round: number
}

interface ToastItemProps {
  toast: ToastMessage
  onDismiss: (id: number) => void
}

/** One toast. Its timer pauses while hovered or focused and carries on when that ends. */
function ToastItem({ onDismiss, toast }: ToastItemProps) {
  const t = useT()
  const duration = DURATION_MS[toast.tone]
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const remainingRef = useRef(duration)
  const startedRef = useRef(0)

  const paused = hovered || focused

  useEffect(() => {
    if (paused) return
    startedRef.current = Date.now()
    const timer = window.setTimeout(() => onDismiss(toast.id), remainingRef.current)
    return () => {
      window.clearTimeout(timer)
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedRef.current))
    }
  }, [onDismiss, paused, toast.id])

  return (
    <div
      aria-live={toast.tone === 'error' ? 'assertive' : 'polite'}
      className={`toast toast--${toast.tone}${paused ? ' is-paused' : ''}`}
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      onFocus={() => setFocused(true)}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      role={toast.tone === 'error' ? 'alert' : 'status'}
      style={{ '--toast-duration': `${duration}ms` } as CSSProperties}
    >
      <span className="toast__text">{toast.text}</span>
      <button type="button" onClick={() => onDismiss(toast.id)} aria-label={t('common.dismiss')}>×</button>
      <span aria-hidden="true" className="toast__bar" />
    </div>
  )
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const nextId = useRef(1)

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const showToast = useCallback((text: string, tone: ToastTone = 'info') => {
    const now = Date.now()
    setToasts((current) => {
      const same = current.find((toast) => toast.text === text && now - toast.shownAt <= MERGE_WINDOW_MS)
      if (same) {
        return current.map((toast) => toast === same ? { ...toast, tone, shownAt: now, round: toast.round + 1 } : toast)
      }
      const id = nextId.current
      nextId.current += 1
      return [...current, { id, text, tone, shownAt: now, round: 0 }].slice(-MAX_TOASTS)
    })
  }, [])

  const value = useMemo<ToastContextValue>(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-stack">
          {toasts.map((toast) => (
            <ToastItem key={`${toast.id}-${toast.round}`} onDismiss={dismiss} toast={toast} />
          ))}
        </div>
      )}
    </ToastContext.Provider>
  )
}

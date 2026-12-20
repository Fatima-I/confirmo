import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface SheetProps {
  /** id of the element that names the dialog. */
  labelledBy: string
  onClose: () => void
  children: ReactNode
  /** panel: bottom sheet on mobile, side panel on desktop. dialog: small sheet for a single decision. */
  variant?: 'panel' | 'dialog'
  className?: string
}

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

let scrollLocks = 0

function lockScroll() {
  scrollLocks += 1
  if (scrollLocks === 1) document.body.style.overflow = 'hidden'
}

function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) document.body.style.removeProperty('overflow')
}

function focusableIn(element: HTMLElement | null): HTMLElement[] {
  if (!element) return []
  return [...element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((node) => node.getClientRects().length > 0)
}

/** Modal sheet with a focus trap. Escape and the backdrop close it, and focus returns to where it was. */
export function Sheet({ children, className = '', labelledBy, onClose, variant = 'panel' }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    lockScroll()
    panelRef.current?.focus()
    return () => {
      unlockScroll()
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return
    const items = focusableIn(panelRef.current)
    if (!items.length) {
      event.preventDefault()
      panelRef.current?.focus()
      return
    }
    const first = items[0]
    const last = items[items.length - 1]
    const active = document.activeElement
    if (event.shiftKey && (active === first || active === panelRef.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return createPortal(
    <div className={`sheet sheet--${variant}`} onKeyDown={handleKeyDown}>
      <div className="sheet__backdrop" aria-hidden="true" onClick={onClose} />
      <div
        aria-labelledby={labelledBy}
        aria-modal="true"
        className={`sheet__panel ${className}`.trim()}
        ref={panelRef}
        role="dialog"
        tabIndex={-1}
      >
        {children}
      </div>
    </div>,
    document.body,
  )
}

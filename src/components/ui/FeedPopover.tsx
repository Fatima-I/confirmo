import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useLang, useT } from '../../i18n/hooks.ts'
import { relativeTime } from '../../lib/format.ts'

export interface FeedItem {
  id: string
  content: ReactNode
  /** ISO time of the event. */
  at: string
  unread: boolean
  /** When given, the row is a button that closes the panel and then calls this. */
  onSelect?: () => void
}

interface FeedPopoverProps {
  /** Accessible name of the trigger, e.g. "Notifications, 3 unread". */
  buttonLabel: string
  buttonContent: ReactNode
  buttonClassName?: string
  /** Shown on the trigger's corner; absolutely positioned, so it never shifts the layout. */
  badge?: ReactNode
  title: string
  items: FeedItem[]
  emptyText: string
  onMarkAllRead: () => void
  className?: string
}

const PANEL_WIDTH = 360
const EDGE = 8
const FOCUSABLE = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'

interface Anchor {
  top: number
  start: number
  width: number
}

/** Where the desktop dropdown goes: under the trigger, kept inside the window, mirrored in RTL. */
function anchorFor(trigger: HTMLElement): Anchor {
  const rect = trigger.getBoundingClientRect()
  const viewport = document.documentElement.clientWidth
  const width = Math.min(PANEL_WIDTH, viewport - EDGE * 2)
  const rtl = getComputedStyle(trigger).direction === 'rtl'
  const triggerStart = rtl ? viewport - rect.right : rect.left
  const start = Math.max(EDGE, Math.min(triggerStart, viewport - width - EDGE))
  return { top: rect.bottom + EDGE, start, width }
}

/**
 * A trigger button and its feed panel: a dropdown under the trigger on wide screens, a bottom
 * sheet on phones (CSS decides). Escape and a click outside close it; focus stays inside while
 * it is open and goes back to the trigger when it closes.
 */
export function FeedPopover({
  badge,
  buttonClassName = '',
  buttonContent,
  buttonLabel,
  className = '',
  emptyText,
  items,
  onMarkAllRead,
  title,
}: FeedPopoverProps) {
  const t = useT()
  const { lang } = useLang()
  const [anchor, setAnchor] = useState<Anchor | null>(null)
  const open = anchor !== null
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const panelId = useId()

  const close = useCallback((returnFocus: boolean) => {
    setAnchor(null)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  const toggle = () => {
    if (open) close(true)
    else if (triggerRef.current) setAnchor(anchorFor(triggerRef.current))
  }

  useEffect(() => {
    if (!open) return
    panelRef.current?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      close(false)
    }
    const follow = () => {
      if (triggerRef.current) setAnchor(anchorFor(triggerRef.current))
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('resize', follow)
    window.addEventListener('scroll', follow, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('resize', follow)
      window.removeEventListener('scroll', follow, true)
    }
  }, [close, open])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      close(true)
      return
    }
    if (event.key !== 'Tab' || !panelRef.current) return
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
    if (!focusable.length) {
      event.preventDefault()
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const unreadCount = items.filter((item) => item.unread).length
  const now = new Date()
  const panelStyle = anchor
    ? { '--feed-top': `${anchor.top}px`, '--feed-start': `${anchor.start}px`, '--feed-width': `${anchor.width}px` } as CSSProperties
    : undefined

  return (
    <div className={`feed-popover ${className}`.trim()} ref={rootRef}>
      <button
        aria-controls={open ? panelId : undefined}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={buttonLabel}
        className={`feed-trigger ${buttonClassName}`.trim()}
        onClick={toggle}
        ref={triggerRef}
        type="button"
      >
        {buttonContent}
        {badge}
      </button>

      {open && (
        <div
          aria-labelledby={titleId}
          className="feed-panel"
          id={panelId}
          onKeyDown={onKeyDown}
          ref={panelRef}
          role="dialog"
          style={panelStyle}
          tabIndex={-1}
        >
          <div className="feed-panel__head">
            <h2 className="feed-panel__title" id={titleId}>{title}</h2>
            <button
              className="feed-panel__mark"
              disabled={unreadCount === 0}
              onClick={onMarkAllRead}
              type="button"
            >
              {t('feed.markAllRead')}
            </button>
          </div>
          {items.length === 0 ? (
            <p className="feed-panel__empty">{emptyText}</p>
          ) : (
            <ul className="feed-panel__list">
              {items.map((item) => {
                const body = (
                  <>
                    <span aria-hidden="true" className={`feed-row__marker${item.unread ? ' is-unread' : ''}`} />
                    <span className="feed-row__text">
                      {item.unread && <span className="visually-hidden">{t('feed.unread')} </span>}
                      {item.content}
                    </span>
                    <time className="feed-row__time" dateTime={item.at}>{relativeTime(item.at, now, lang)}</time>
                  </>
                )
                return (
                  <li key={item.id}>
                    {item.onSelect ? (
                      <button
                        className={`feed-row${item.unread ? ' is-unread' : ''}`}
                        onClick={() => {
                          close(true)
                          item.onSelect?.()
                        }}
                        type="button"
                      >
                        {body}
                      </button>
                    ) : (
                      <div className={`feed-row${item.unread ? ' is-unread' : ''}`}>{body}</div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { useT } from '../../i18n/hooks.ts'

interface BoardMenuProps {
  autoWhatsApp: boolean
  onAutoWhatsAppChange: (on: boolean) => void
}

/** Small settings menu in the board header. */
export function BoardMenu({ autoWhatsApp, onAutoWhatsAppChange }: BoardMenuProps) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const baseId = useId()
  const panelId = `${baseId}-panel`
  const labelId = `${baseId}-auto-label`
  const hintId = `${baseId}-auto-hint`

  useEffect(() => {
    if (!open) return
    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div
      className="board-menu"
      onBlur={(event) => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      ref={rootRef}
    >
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={t('sellerBoard.menu.open')}
        className="icon-button"
        onClick={() => setOpen(!open)}
        ref={buttonRef}
        title={t('sellerBoard.menu.open')}
        type="button"
      >
        <SlidersHorizontal aria-hidden="true" size={20} strokeWidth={1.75} />
      </button>
      {open && (
        <div className="board-menu__panel" id={panelId} role="group" aria-label={t('sellerBoard.menu.title')}>
          <p className="board-menu__title">{t('sellerBoard.menu.title')}</p>
          <button
            aria-checked={autoWhatsApp}
            aria-describedby={hintId}
            aria-labelledby={labelId}
            className="board-menu__toggle"
            onClick={() => onAutoWhatsAppChange(!autoWhatsApp)}
            role="switch"
            type="button"
          >
            <span className="board-menu__toggle-copy">
              <span id={labelId}>{t('sellerBoard.menu.autoWhatsApp')}</span>
              <span className="board-menu__state">
                {autoWhatsApp ? t('sellerBoard.menu.autoWhatsAppOn') : t('sellerBoard.menu.autoWhatsAppOff')}
              </span>
            </span>
            <span className="switch" aria-hidden="true"><span /></span>
          </button>
          <p className="board-menu__hint" id={hintId}>{t('sellerBoard.menu.autoWhatsAppHint')}</p>
        </div>
      )}
    </div>
  )
}

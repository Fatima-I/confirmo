const VIEW_KEY = 'confirmo.view'

/** Desktop orders page layout: the status columns, or one list with filters. */
export type BoardView = 'board' | 'list'

export function getBoardView(): BoardView {
  try {
    return window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'board'
  } catch {
    return 'board'
  }
}

export function setBoardView(view: BoardView): void {
  try {
    window.localStorage.setItem(VIEW_KEY, view)
  } catch {
    // The choice still applies until the page reloads.
  }
}

/** Router state that asks the orders page to open one order's detail panel (from the notification centre). */
export interface OpenOrderState {
  openOrder: string
}

export function openOrderState(orderId: string): OpenOrderState {
  return { openOrder: orderId }
}

export function readOpenOrder(state: unknown): string | null {
  if (typeof state !== 'object' || state === null || !('openOrder' in state)) return null
  const value = (state as { openOrder: unknown }).openOrder
  return typeof value === 'string' && value ? value : null
}

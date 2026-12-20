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

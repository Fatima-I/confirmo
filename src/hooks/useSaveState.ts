import { useCallback, useState } from 'react'
import { ApiError } from '../lib/api.ts'
import type { ApiErrorCode } from '../lib/types.ts'

export type SaveState =
  | { status: 'idle' }
  | { status: 'saving' }
  | { status: 'saved' }
  | { status: 'error'; code: ApiErrorCode }

/** Tracks one settings section's Save: saving, a "Saved" confirmation, or a mapped error. */
export function useSaveState() {
  const [state, setState] = useState<SaveState>({ status: 'idle' })

  const run = useCallback(async (save: () => Promise<void>): Promise<boolean> => {
    setState({ status: 'saving' })
    try {
      await save()
      setState({ status: 'saved' })
      return true
    } catch (error) {
      setState({ status: 'error', code: error instanceof ApiError ? error.code : 'unknown' })
      return false
    }
  }, [])

  /** Call when the seller edits again, so an old "Saved" does not linger. */
  const reset = useCallback(() => setState({ status: 'idle' }), [])

  return { state, run, reset }
}

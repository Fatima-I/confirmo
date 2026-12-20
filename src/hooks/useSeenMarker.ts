import { useCallback, useState, useSyncExternalStore } from 'react'
import { readSeen, subscribeSeen, writeSeen } from '../lib/seenMarker.ts'

/**
 * A "read up to" time for this device. Returns the stored time (or null before the first
 * "Mark all as read") and a function that sets it to now. Every component that uses the same
 * key updates together, also across tabs.
 */
export function useSeenMarker(key: string): [number | null, () => void] {
  // Kept in memory too, so "Mark all as read" still works for this visit when storage is blocked.
  const [local, setLocal] = useState<{ key: string; time: number } | null>(null)
  const stored = useSyncExternalStore(subscribeSeen, () => readSeen(key), () => null)
  const localTime = local?.key === key ? local.time : null
  const seen = stored === null ? localTime : localTime === null ? stored : Math.max(stored, localTime)

  const markNow = useCallback(() => {
    const now = Date.now()
    setLocal({ key, time: now })
    writeSeen(key, now)
  }, [key])

  return [seen, markNow]
}

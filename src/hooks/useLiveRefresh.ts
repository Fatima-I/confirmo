import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeKey } from '../lib/realtime.ts'

export interface LiveRefreshState<T> {
  data: T | null
  loading: boolean
  error: Error | null
  reload: () => Promise<void>
  lastUpdated: Date | null
}

export function useLiveRefresh<T>(
  load: () => Promise<T>,
  signalKey: string | null,
): LiveRefreshState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const requestId = useRef(0)

  const reload = useCallback(async () => {
    const currentRequest = ++requestId.current
    setLoading(true)
    setError(null)

    try {
      const result = await load()
      if (currentRequest !== requestId.current) return
      setData(result)
      setLastUpdated(new Date())
    } catch (reason) {
      if (currentRequest !== requestId.current) return
      setError(reason instanceof Error ? reason : new Error(String(reason)))
    } finally {
      if (currentRequest === requestId.current) setLoading(false)
    }
  }, [load])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return reload()
    })

    const unsubscribe = signalKey
      ? subscribeKey(signalKey, () => {
        if (active) void reload()
      })
      : undefined

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload()
    }, 10_000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      requestId.current += 1
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      unsubscribe?.()
    }
  }, [reload, signalKey])

  return { data, loading, error, reload, lastUpdated }
}

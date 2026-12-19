import { useCallback, useEffect, useRef, useState } from 'react'
import { subscribeOrder, subscribeShop, type RealtimeStatus } from '../lib/realtime.ts'

export type LiveSubscription =
  | { type: 'order'; id: string }
  | { type: 'shop'; id: string }

export interface LiveRefreshState<T> {
  data: T | null
  loading: boolean
  error: Error | null
  reload: () => Promise<void>
  lastUpdated: Date | null
}

export function useLiveRefresh<T>(
  load: () => Promise<T>,
  subscription?: LiveSubscription,
): LiveRefreshState<T> {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const requestId = useRef(0)
  const realtimeSubscribed = useRef(false)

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

  const subscriptionType = subscription?.type
  const subscriptionId = subscription?.id

  useEffect(() => {
    let active = true
    realtimeSubscribed.current = false
    void Promise.resolve().then(() => {
      if (active) return reload()
    })

    const onStatus = (status: RealtimeStatus) => {
      if (!active) return
      realtimeSubscribed.current = status === 'SUBSCRIBED'
      if (status === 'SUBSCRIBED') void reload()
    }
    let unsubscribe: (() => void) | undefined
    if (subscriptionType && subscriptionId) {
      unsubscribe = subscriptionType === 'order'
        ? subscribeOrder(subscriptionId, () => void reload(), onStatus)
        : subscribeShop(subscriptionId, () => void reload(), onStatus)
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !realtimeSubscribed.current) {
        void reload()
      }
    }, 10_000)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !realtimeSubscribed.current) {
        void reload()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      active = false
      requestId.current += 1
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      unsubscribe?.()
    }
  }, [reload, subscriptionId, subscriptionType])

  return { data, loading, error, reload, lastUpdated }
}

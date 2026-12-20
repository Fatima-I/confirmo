import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Outlet, useMatch, useParams } from 'react-router-dom'
import { AppShell } from '../../components/layout/AppShell.tsx'
import { PinGate } from '../../components/seller/PinGate.tsx'
import { SellerNav } from '../../components/seller/SellerNav.tsx'
import { SellerContext, type SellerContextValue } from '../../components/seller/sellerContext.ts'
import { ErrorState } from '../../components/ui/ErrorState.tsx'
import { Paper } from '../../components/ui/Paper.tsx'
import { Stamp } from '../../components/ui/Stamp.tsx'
import { useToast } from '../../components/ui/useToast.ts'
import { useLiveRefresh } from '../../hooks/useLiveRefresh.ts'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerGetShop, sellerListOrders, sellerTodayStats } from '../../lib/api.ts'
import { countNeedsAction } from '../../lib/board.ts'
import { isEmbedded } from '../../lib/embed.ts'
import { isAutoWhatsAppOn, setAutoWhatsApp as storeAutoWhatsApp } from '../../lib/autoWhatsApp.ts'
import { isChimeMuted, playChime, setChimeMuted, unlockChime } from '../../lib/chime.ts'
import {
  clearSellerSecret,
  getSellerSecret,
  isPinUnlocked,
  isSellerLinkSaved,
  sellerPagePath,
  setSellerSession,
} from '../../lib/sellerSession.ts'
import { notify } from '../../lib/notify.ts'
import { upsertSavedShop } from '../../lib/shopList.ts'
import type { TranslationKey } from '../../i18n/types.ts'
import type { ApiErrorCode, OrderStatus, SellerOrder, Shop, TodayStats } from '../../lib/types.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { BRAND_NAME } from '../../config/brand.ts'

const HIGHLIGHT_MS = 2600

const RIDER_OUTCOME_TITLES: Partial<Record<OrderStatus, TranslationKey>> = {
  delivered: 'notifications.riderDelivered',
  refused: 'notifications.riderRefused',
  unreachable: 'notifications.riderUnreachable',
}

interface BoardData {
  orders: SellerOrder[]
  stats: TodayStats
}

export function InvalidSellerLink() {
  const t = useT()
  return (
    <AppShell className="seller-invalid">
      <Paper className="seller-invalid__paper" receipt>
        <div className="seller-invalid__stamp">
          <Stamp text={t('sellerBoard.invalidStamp')} tone="red" />
        </div>
        <h1>{t('sellerBoard.invalidTitle')}</h1>
        <p>{t('sellerBoard.invalidDescription')}</p>
        {!isEmbedded() && <Link className="button button--primary" to="/new">{t('sellerBoard.invalidAction')}</Link>}
      </Paper>
    </AppShell>
  )
}

function LayoutSkeleton() {
  const t = useT()
  return (
    <div className="seller-app seller-app--loading" role="status" aria-label={t('sellerBoard.loading')}>
      <div className="seller-sidebar seller-sidebar--skeleton" aria-hidden="true"><span /><span /><span /><span /></div>
      <main className="seller-main">
        <div className="seller-main__inner">
          <div className="board-skeleton">
            <span className="board-skeleton__title" />
            <div className="board-skeleton__stats"><span /><span /><span /></div>
            <span className="board-skeleton__search" />
            <div className="board-skeleton__cards"><span /><span /><span /></div>
          </div>
        </div>
      </main>
    </div>
  )
}

/** Route element for /s/:secret; remounts the layout whenever the secret changes. */
export function SellerRoute() {
  const t = useT()
  const { secret } = useParams()
  // Every seller page holds a private link: never listed by search engines.
  usePageTitle(secret ? null : t('pageTitles.invalidSeller', { app: BRAND_NAME }), { noindex: true })
  if (!secret) return <InvalidSellerLink />
  return <SellerLayout key={secret} secret={secret} />
}

function SellerLayout({ secret }: { secret: string }) {
  const t = useT()
  const [shop, setShop] = useState<Shop | null>(null)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [unlocked, setUnlocked] = useState(() => isPinUnlocked(secret))

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await sellerGetShop({ secret })
        if (!active) return
        // In the /demo frames the shop works from the URL alone and is never remembered.
        // Demo shops are never remembered either, even when a demo page opens one in its own tab (the parcel slip).
        if (!isEmbedded() && !result.is_demo) setSellerSession(secret, result.name)
        setShop(result)
        setError(null)
      } catch (reason) {
        if (!active) return
        const code = reason instanceof ApiError ? reason.code : 'unknown'
        // Only forget the stored key when it is this same invalid one; never touch another shop's key.
        if (code === 'invalid_secret' && !isEmbedded() && getSellerSecret() === secret) clearSellerSecret()
        setError(code)
      }
    })
    return () => {
      active = false
    }
  }, [attempt, secret])

  // The pages inside the workspace name their own tab; until then the layout does.
  let layoutTitle: string | null = null
  if (error === 'invalid_secret') layoutTitle = t('pageTitles.invalidSeller', { app: BRAND_NAME })
  else if (!shop) layoutTitle = t('pageTitles.sellerLoading', { app: BRAND_NAME })
  else if (shop.has_pin && !unlocked) layoutTitle = t('pageTitles.sellerLocked', { shop: shop.name })
  usePageTitle(layoutTitle)

  if (error === 'invalid_secret') return <InvalidSellerLink />
  if (!shop && error) {
    return (
      <AppShell className="seller-board-state">
        <ErrorState message={t(`errors.${error}`)} onRetry={() => {
          setError(null)
          setAttempt((count) => count + 1)
        }} />
      </AppShell>
    )
  }
  if (!shop) return <LayoutSkeleton />
  if (shop.has_pin && !unlocked) {
    return <PinGate onUnlocked={() => setUnlocked(true)} secret={secret} shopColour={shop.color} shopName={shop.name} />
  }
  return <SellerWorkspace onShopChange={setShop} secret={secret} shop={shop} />
}

function SellerWorkspace({ onShopChange, secret, shop }: { secret: string; shop: Shop; onShopChange: (shop: Shop) => void }) {
  const showToast = useToast()
  const t = useT()
  const [muted, setMutedState] = useState(isChimeMuted)
  const embedded = isEmbedded()
  const onSlip = useMatch('/s/:secret/slip/:orderId') !== null
  // The demo never opens WhatsApp by itself and has no seller link to save.
  const [autoWhatsApp, setAutoWhatsAppState] = useState(() => !embedded && isAutoWhatsAppOn())
  const [linkSaved, setLinkSaved] = useState(() => embedded || isSellerLinkSaved(secret))
  const [unseen, setUnseen] = useState(0)
  const [highlighted, setHighlighted] = useState<ReadonlySet<string>>(() => new Set())
  const snapshotRef = useRef<Map<string, SellerOrder['status']> | null>(null)
  const alertedRef = useRef<Set<string>>(new Set())
  const translateRef = useRef(t)

  useEffect(() => {
    translateRef.current = t
  }, [t])

  // Audio may only start after a user gesture, so unlock the chime on the first interaction.
  useEffect(() => {
    const unlock = () => {
      unlockChime()
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [])

  useEffect(() => {
    const clearUnseen = () => {
      if (document.visibilityState === 'visible' && document.hasFocus()) setUnseen(0)
    }
    window.addEventListener('focus', clearUnseen)
    document.addEventListener('visibilitychange', clearUnseen)
    return () => {
      window.removeEventListener('focus', clearUnseen)
      document.removeEventListener('visibilitychange', clearUnseen)
    }
  }, [])


  const detectConfirmations = useCallback((orders: SellerOrder[]) => {
    const previous = snapshotRef.current
    snapshotRef.current = new Map(orders.map((order) => [order.id, order.status]))
    // The first load is a baseline rather than news.
    if (!previous) return

    const translate = translateRef.current
    const amountOf = (order: SellerOrder) =>
      `${translate('common.rupees')} ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(order.total)}`
    const bodyOf = (order: SellerOrder) =>
      translate('notifications.sellerBody', { name: order.customer_name?.trim() || order.code, amount: amountOf(order) })
    const boardUrl = sellerPagePath(secret)

    // A rider's outcome moves a dispatched order on: delivered, refused or could not reach.
    for (const order of orders) {
      if (previous.get(order.id) !== 'dispatched') continue
      const titleKey = RIDER_OUTCOME_TITLES[order.status]
      if (!titleKey) continue
      notify({ title: translate(titleKey, { code: order.code }), body: bodyOf(order), url: boardUrl, tag: `order-${order.id}` })
    }

    const fresh = orders.filter((order) =>
      order.status === 'confirmed'
      && previous.get(order.id) !== 'confirmed'
      && !alertedRef.current.has(order.id),
    )
    if (!fresh.length) return

    for (const order of fresh) alertedRef.current.add(order.id)
    showToast(translate('sellerBoard.needsOkToast', { code: fresh[0].code }))
    for (const order of fresh) {
      notify({
        title: translate('sellerBoard.needsOkToast', { code: order.code }),
        body: bodyOf(order),
        url: boardUrl,
        tag: `order-${order.id}`,
      })
    }
    playChime()
    if (!document.hasFocus() || document.visibilityState !== 'visible') {
      setUnseen((count) => count + fresh.length)
    }

    const ids = fresh.map((order) => order.id)
    setHighlighted((current) => new Set([...current, ...ids]))
    window.setTimeout(() => {
      setHighlighted((current) => {
        const next = new Set(current)
        for (const id of ids) next.delete(id)
        return next
      })
    }, HIGHLIGHT_MS)
  }, [secret, showToast])

  const loadBoard = useCallback(async (): Promise<BoardData> => {
    const [orders, stats] = await Promise.all([
      sellerListOrders({ secret }),
      sellerTodayStats({ secret }),
    ])
    detectConfirmations(orders)
    return { orders, stats }
  }, [detectConfirmations, secret])

  const { data, error, lastUpdated, loading, reload } = useLiveRefresh(loadBoard, shop.signal_key)

  const updateShop = useCallback((next: Shop) => {
    onShopChange(next)
    if (!embedded) upsertSavedShop({ name: next.name, secret })
  }, [embedded, onShopChange, secret])

  const setMuted = useCallback((next: boolean) => {
    setChimeMuted(next)
    setMutedState(next)
  }, [])

  const setAutoWhatsApp = useCallback((on: boolean) => {
    if (embedded) return false
    const stored = storeAutoWhatsApp(on)
    if (stored) setAutoWhatsAppState(on)
    return stored
  }, [embedded])

  const orders = data?.orders ?? null
  const needsAction = useMemo(() => countNeedsAction(orders ?? []), [orders])

  const value = useMemo<SellerContextValue>(() => ({
    secret,
    shop,
    updateShop,
    orders,
    stats: data?.stats ?? null,
    ordersError: error ? (error instanceof ApiError ? error.code : 'unknown') : null,
    ordersLoading: loading,
    lastUpdated,
    reload,
    highlighted,
    needsAction,
    unseen,
    muted,
    setMuted,
    autoWhatsApp,
    setAutoWhatsApp,
    linkSaved,
    setLinkSaved,
  }), [autoWhatsApp, data, error, highlighted, lastUpdated, linkSaved, loading, muted, needsAction, orders, reload, secret, setAutoWhatsApp, setMuted, shop, unseen, updateShop])

  // The parcel slip is a print page: inside the PIN gate, but without the sidebar and tabs.
  if (onSlip) {
    return <SellerContext.Provider value={value}><Outlet /></SellerContext.Provider>
  }

  return (
    <SellerContext.Provider value={value}>
      <div className="seller-app">
        <a className="skip-link" href="#seller-main">{t('sellerNav.skipToContent')}</a>
        <SellerNav />
        <main className="seller-main" id="seller-main" tabIndex={-1}>
          <div className="seller-main__inner">
            <Outlet />
          </div>
        </main>
      </div>
    </SellerContext.Provider>
  )
}

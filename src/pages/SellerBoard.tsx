import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Plus, Search, Volume2, VolumeX, X } from 'lucide-react'
import { BoardMenu } from '../components/seller/BoardMenu.tsx'
import { AppShell } from '../components/layout/AppShell.tsx'
import { OrderCard } from '../components/seller/OrderCard.tsx'
import { OrderDetailPanel } from '../components/seller/OrderDetailPanel.tsx'
import { SellerLinkCard } from '../components/seller/SellerLinkCard.tsx'
import { TellCustomerSheet } from '../components/seller/TellCustomerSheet.tsx'
import { Button } from '../components/ui/Button.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'
import { useToast } from '../components/ui/useToast.ts'
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts'
import { useNow } from '../hooks/useNow.ts'
import { useLang, useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import { ApiError, sellerGetShop, sellerListOrders, sellerTodayStats } from '../lib/api.ts'
import { BOARD_COLUMNS, groupByColumn, type BoardColumn } from '../lib/board.ts'
import { isAutoWhatsAppOn, setAutoWhatsApp } from '../lib/autoWhatsApp.ts'
import { isChimeMuted, playChime, setChimeMuted, unlockChime } from '../lib/chime.ts'
import { relativeTime } from '../lib/format.ts'
import type { TellCustomerTarget } from '../lib/sellerMessages.ts'
import {
  clearSellerSecret,
  getSellerSecret,
  isSellerLinkSaved,
  setSellerSecret,
} from '../lib/sellerSession.ts'
import type { ApiErrorCode, OrderStatus, SellerOrder, Shop, TodayStats } from '../lib/types.ts'

const SEARCH_DEBOUNCE_MS = 250
const HIGHLIGHT_MS = 2600

interface BoardData {
  orders: SellerOrder[]
  stats: TodayStats
}

interface StatusSnapshot {
  search: string
  statuses: Map<string, OrderStatus>
}

function InvalidSellerLink() {
  const t = useT()
  return (
    <AppShell className="seller-invalid">
      <Paper className="seller-invalid__paper" receipt>
        <div className="seller-invalid__stamp">
          <Stamp text={t('sellerBoard.invalidStamp')} tone="red" />
        </div>
        <h1>{t('sellerBoard.invalidTitle')}</h1>
        <p>{t('sellerBoard.invalidDescription')}</p>
        <Link className="button button--primary" to="/new">{t('sellerBoard.invalidAction')}</Link>
      </Paper>
    </AppShell>
  )
}

function BoardSkeleton() {
  const t = useT()
  return (
    <div className="board-skeleton" role="status" aria-label={t('sellerBoard.loading')}>
      <div className="board-skeleton__stats"><span /><span /><span /></div>
      <span className="board-skeleton__search" />
      <div className="board-skeleton__cards"><span /><span /><span /></div>
    </div>
  )
}

function ShopLoader({ secret }: { secret: string }) {
  const t = useT()
  const [shop, setShop] = useState<Shop | null>(null)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await sellerGetShop({ secret })
        if (!active) return
        setSellerSecret(secret)
        setShop(result)
        setError(null)
      } catch (reason) {
        if (!active) return
        const code = reason instanceof ApiError ? reason.code : 'unknown'
        // Only forget the stored key when it is this same invalid one; never touch a different shop's key.
        if (code === 'invalid_secret' && getSellerSecret() === secret) clearSellerSecret()
        setError(code)
      }
    })
    return () => {
      active = false
    }
  }, [attempt, secret])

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
  if (!shop) return <AppShell className="seller-board-state"><BoardSkeleton /></AppShell>
  return <Board secret={secret} shop={shop} />
}

function Board({ secret, shop }: { secret: string; shop: Shop }) {
  const t = useT()
  const { lang } = useLang()
  const showToast = useToast()
  const now = useNow(1000)
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [muted, setMuted] = useState(isChimeMuted)
  const [unseen, setUnseen] = useState(0)
  const [highlighted, setHighlighted] = useState<ReadonlySet<string>>(() => new Set())
  const [activeColumn, setActiveColumn] = useState<BoardColumn | null>(null)
  const [closedExpanded, setClosedExpanded] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tell, setTell] = useState<{ target: TellCustomerTarget; statusChange: boolean } | null>(null)
  const [autoWhatsApp, setAutoWhatsAppState] = useState(isAutoWhatsAppOn)
  const [linkSaved, setLinkSaved] = useState(() => isSellerLinkSaved(secret))
  const [bannerHidden, setBannerHidden] = useState(false)
  const snapshotRef = useRef<StatusSnapshot | null>(null)
  const alertedRef = useRef<Set<string>>(new Set())
  const translateRef = useRef(t)

  useEffect(() => {
    translateRef.current = t
  }, [t])

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput])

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

  const boardTitle = `${shop.name} · ${t('sellerBoard.title')}`
  useEffect(() => {
    const original = document.title
    return () => {
      document.title = original
    }
  }, [])
  useEffect(() => {
    document.title = unseen > 0 ? `(${unseen}) ${boardTitle}` : boardTitle
  }, [boardTitle, unseen])

  const detectConfirmations = useCallback((orders: SellerOrder[], searchKey: string) => {
    const previous = snapshotRef.current
    snapshotRef.current = { search: searchKey, statuses: new Map(orders.map((order) => [order.id, order.status])) }
    // The first load, or a different search, is a new baseline rather than news.
    if (!previous || previous.search !== searchKey) return

    const fresh = orders.filter((order) =>
      order.status === 'confirmed'
      && previous.statuses.get(order.id) !== 'confirmed'
      && !alertedRef.current.has(order.id),
    )
    if (!fresh.length) return

    for (const order of fresh) alertedRef.current.add(order.id)
    const latest = fresh[0]
    const translate = translateRef.current
    const name = latest.customer_name?.trim()
    showToast(name
      ? translate('sellerBoard.confirmedToast', { code: latest.code, name })
      : translate('sellerBoard.confirmedToastNoName', { code: latest.code }))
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
  }, [showToast])

  const loadBoard = useCallback(async (): Promise<BoardData> => {
    const [orders, stats] = await Promise.all([
      sellerListOrders({ secret, search: search || null }),
      sellerTodayStats({ secret }),
    ])
    detectConfirmations(orders, search)
    return { orders, stats }
  }, [detectConfirmations, search, secret])

  const { data, error, lastUpdated, loading, reload } = useLiveRefresh(loadBoard, shop.signal_key)
  const orders = useMemo(() => data?.orders ?? [], [data])
  const groups = useMemo(() => groupByColumn(orders), [orders])
  const currentColumn: BoardColumn = activeColumn ?? (groups.confirmed.length ? 'confirmed' : 'waiting')
  const selectedVersion = selectedId ? orders.find((order) => order.id === selectedId)?.updated_at ?? null : null

  const changeAutoWhatsApp = (on: boolean) => {
    if (setAutoWhatsApp(on)) setAutoWhatsAppState(on)
    else showToast(t('sellerBoard.menu.saveFailed'))
  }

  const toggleMute = () => {
    const next = !muted
    setMuted(next)
    setChimeMuted(next)
    if (!next) unlockChime()
  }

  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = lang === 'ur' ? 'ArrowLeft' : 'ArrowRight'
    const backward = lang === 'ur' ? 'ArrowRight' : 'ArrowLeft'
    let nextIndex: number | null = null
    if (event.key === forward) nextIndex = (index + 1) % BOARD_COLUMNS.length
    else if (event.key === backward) nextIndex = (index - 1 + BOARD_COLUMNS.length) % BOARD_COLUMNS.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = BOARD_COLUMNS.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const column = BOARD_COLUMNS[nextIndex]
    setActiveColumn(column)
    document.getElementById(`board-tab-${column}`)?.focus()
  }

  const boardEmpty = Boolean(data) && orders.length === 0 && !search
  const searchEmpty = Boolean(data) && orders.length === 0 && Boolean(search)
  const lastUpdatedText = lastUpdated
    ? t('sellerBoard.updatedAgo', { time: relativeTime(lastUpdated, new Date(Math.max(now, lastUpdated.getTime())), lang) })
    : null

  let content
  if (!data && loading) {
    content = <BoardSkeleton />
  } else if (!data) {
    const code = error instanceof ApiError ? error.code : 'unknown'
    content = <ErrorState message={t(`errors.${code}`)} onRetry={() => void reload()} />
  } else {
    content = (
      <>
        <section className="today-strip" aria-labelledby="today-title">
          <h2 className="visually-hidden" id="today-title">{t('sellerBoard.todayTitle')}</h2>
          <dl className="today-strip__tiles">
            <div className="today-strip__tile">
              <dt>{t('sellerBoard.ordersToday')}</dt>
              <dd className="today-strip__count">{new Intl.NumberFormat('en-PK').format(data.stats.orders_today)}</dd>
            </div>
            <div className="today-strip__tile">
              <dt>{t('sellerBoard.confirmedValue')}</dt>
              <dd><Money amount={data.stats.confirmed_value_today} /></dd>
            </div>
            <div className="today-strip__tile today-strip__tile--collect">
              <dt>{t('sellerBoard.toCollect')}</dt>
              <dd><Money amount={data.stats.pending_cod} /></dd>
            </div>
          </dl>
        </section>

        {boardEmpty ? (
          <div className="board-empty">
            <h2>{t('sellerBoard.boardEmptyTitle')}</h2>
            <p>{t('sellerBoard.boardEmptyDescription')}</p>
            <Link className="button button--primary" to="/new">{t('sellerBoard.createFirst')}</Link>
          </div>
        ) : (
          <>
            <div className="board-search" role="search">
              <label className="visually-hidden" htmlFor="board-search">{t('sellerBoard.searchLabel')}</label>
              <Search aria-hidden="true" className="board-search__icon" size={18} strokeWidth={1.75} />
              <input
                autoComplete="off"
                className="field__control board-search__input"
                dir="auto"
                enterKeyHint="search"
                id="board-search"
                maxLength={200}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder={t('sellerBoard.searchPlaceholder')}
                type="search"
                value={searchInput}
              />
              {searchInput && (
                <button
                  aria-label={t('sellerBoard.clearSearch')}
                  className="icon-button board-search__clear"
                  onClick={() => setSearchInput('')}
                  type="button"
                >
                  <X aria-hidden="true" size={18} strokeWidth={1.75} />
                </button>
              )}
            </div>

            {searchEmpty ? (
              <p className="board-search__empty" role="status">{t('sellerBoard.searchEmpty', { query: search })}</p>
            ) : (
              <>
                <div className="board-tabs" role="tablist" aria-label={t('sellerBoard.columnsLabel')}>
                  {BOARD_COLUMNS.map((column, index) => (
                    <button
                      aria-controls={`board-column-${column}`}
                      aria-selected={currentColumn === column}
                      className="board-tabs__tab"
                      id={`board-tab-${column}`}
                      key={column}
                      onClick={() => setActiveColumn(column)}
                      onKeyDown={(event) => handleTabKey(event, index)}
                      role="tab"
                      tabIndex={currentColumn === column ? 0 : -1}
                      type="button"
                    >
                      <span>{t(`sellerBoard.tabs.${column}` as TranslationKey)}</span>
                      <span className="board-tabs__count">{groups[column].length}</span>
                    </button>
                  ))}
                </div>

                <div className={`board${closedExpanded ? '' : ' board--closed-collapsed'}`}>
                  {BOARD_COLUMNS.map((column) => {
                    const columnOrders = groups[column]
                    const isClosed = column === 'closed'
                    return (
                      <section
                        aria-labelledby={`board-heading-${column}`}
                        className={`board__column board__column--${column}${currentColumn === column ? ' is-active' : ''}`}
                        id={`board-column-${column}`}
                        key={column}
                        role="tabpanel"
                      >
                        <div className="board__column-head">
                          <h2 id={`board-heading-${column}`}>
                            {t(`sellerBoard.columns.${column}` as TranslationKey)}
                            <span className="board__column-count">{columnOrders.length}</span>
                          </h2>
                          {isClosed && (
                            <button
                              aria-controls={`board-list-${column}`}
                              aria-expanded={closedExpanded}
                              className="board__closed-toggle"
                              onClick={() => setClosedExpanded((expanded) => !expanded)}
                              type="button"
                            >
                              {closedExpanded ? t('sellerBoard.hideClosed') : t('sellerBoard.showClosed')}
                            </button>
                          )}
                        </div>
                        <div className="board__list" id={`board-list-${column}`}>
                          {columnOrders.length === 0 ? (
                            <p className="board__column-empty">{t(`sellerBoard.columnEmpty.${column}` as TranslationKey)}</p>
                          ) : columnOrders.map((order) => (
                            <OrderCard
                              highlighted={highlighted.has(order.id)}
                              key={order.id}
                              now={now}
                              onOpen={setSelectedId}
                              order={order}
                            />
                          ))}
                        </div>
                      </section>
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}
      </>
    )
  }

  return (
    <div className="app-shell seller-board-shell">
      <header className="seller-header">
        <div className="seller-header__inner">
          <span className="seller-header__shop" style={{ color: shop.color }}>{shop.name}</span>
          <div className="seller-header__actions">
            <Link className="button button--primary seller-header__new" to="/new">
              <Plus aria-hidden="true" size={18} strokeWidth={1.75} />
              <span>{t('sellerBoard.newOrder')}</span>
            </Link>
            <button
              aria-label={muted ? t('sellerBoard.turnSoundOn') : t('sellerBoard.turnSoundOff')}
              aria-pressed={!muted}
              className="icon-button"
              onClick={toggleMute}
              title={muted ? t('sellerBoard.turnSoundOn') : t('sellerBoard.turnSoundOff')}
              type="button"
            >
              {muted
                ? <VolumeX aria-hidden="true" size={20} strokeWidth={1.75} />
                : <Volume2 aria-hidden="true" size={20} strokeWidth={1.75} />}
            </button>
            <BoardMenu autoWhatsApp={autoWhatsApp} onAutoWhatsAppChange={changeAutoWhatsApp} />
            <LanguageToggle />
          </div>
        </div>
      </header>

      <main className="page-container seller-board">
        <div className="seller-board__bar">
          <h1 className="seller-board__title">{t('sellerBoard.title')}</h1>
          {data && (
            <p className={`live-indicator${error ? ' live-indicator--offline' : ''}`} aria-live="off">
              <span className="live-indicator__dot" aria-hidden="true" />
              <span>{error ? t('sellerBoard.offline') : t('sellerBoard.live')}</span>
              {lastUpdatedText && <span className="live-indicator__time">· {lastUpdatedText}</span>}
            </p>
          )}
        </div>

        {!linkSaved && !bannerHidden && (
          <div className="save-link-banner">
            <SellerLinkCard
              className="save-link-banner__card"
              onSavedChange={setLinkSaved}
              saved={linkSaved}
              secret={secret}
              whatsapp={shop.whatsapp}
            />
            <Button className="save-link-banner__hide" variant="ghost" onClick={() => setBannerHidden(true)}>
              {t('sellerBoard.hideBanner')}
            </Button>
          </div>
        )}

        {content}
      </main>

      <footer className="site-footer">
        <span className="site-footer__rule" aria-hidden="true" />
      </footer>

      {selectedId && (
        <OrderDetailPanel
          key={selectedId}
          onChanged={() => void reload()}
          onClose={() => setSelectedId(null)}
          onDeleted={() => {
            setSelectedId(null)
            void reload()
          }}
          autoWhatsApp={autoWhatsApp}
          onTell={(target, statusChange) => setTell({ target, statusChange })}
          orderId={selectedId}
          secret={secret}
          shopName={shop.name}
          version={selectedVersion}
        />
      )}
      {tell && (
        <TellCustomerSheet
          key={`${tell.target.orderId}-${tell.target.kind}`}
          offerAutoOpen={tell.statusChange && !autoWhatsApp}
          onAutoOpenEnabled={() => setAutoWhatsAppState(true)}
          onClose={() => setTell(null)}
          shopName={shop.name}
          target={tell.target}
        />
      )}
    </div>
  )
}

export function SellerBoard() {
  const { secret } = useParams()
  if (!secret) return <InvalidSellerLink />
  return <ShopLoader key={secret} secret={secret} />
}

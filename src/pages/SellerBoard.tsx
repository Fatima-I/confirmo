import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import { Search, X } from 'lucide-react'
import { OrderCard } from '../components/seller/OrderCard.tsx'
import { OrderDetailPanel } from '../components/seller/OrderDetailPanel.tsx'
import { SellerLinkCard } from '../components/seller/SellerLinkCard.tsx'
import { TellCustomerSheet } from '../components/seller/TellCustomerSheet.tsx'
import { Button } from '../components/ui/Button.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { Money } from '../components/ui/Money.tsx'
import { useNow } from '../hooks/useNow.ts'
import { useSeller } from '../hooks/useSeller.ts'
import { useLang, useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import { BOARD_COLUMNS, filterOrders, groupByColumn, type BoardColumn } from '../lib/board.ts'
import { isEmbedded } from '../lib/embed.ts'
import { relativeTime } from '../lib/format.ts'
import type { TellCustomerTarget } from '../lib/sellerMessages.ts'
import { hideLinkBannerForSession, isLinkBannerHidden, sellerPagePath } from '../lib/sellerSession.ts'

const SEARCH_DEBOUNCE_MS = 250

export function BoardSkeleton() {
  const t = useT()
  return (
    <div className="board-skeleton" role="status" aria-label={t('sellerBoard.loading')}>
      <span className="board-skeleton__title" />
      <div className="board-skeleton__stats"><span /><span /><span /></div>
      <span className="board-skeleton__search" />
      <div className="board-skeleton__cards"><span /><span /><span /></div>
    </div>
  )
}

/** Orders board: the index page of /s/:secret. Data comes from the seller layout. */
export function SellerBoard() {
  const t = useT()
  const { lang } = useLang()
  const now = useNow(1000)
  const {
    autoWhatsApp,
    highlighted,
    lastUpdated,
    linkSaved,
    needsAction,
    orders: allOrders,
    ordersError,
    ordersLoading,
    reload,
    secret,
    setAutoWhatsApp,
    setLinkSaved,
    shop,
    stats,
  } = useSeller()
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [activeColumn, setActiveColumn] = useState<BoardColumn | null>(null)
  const [closedExpanded, setClosedExpanded] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tell, setTell] = useState<{ target: TellCustomerTarget; statusChange: boolean } | null>(null)
  const [bannerHidden, setBannerHidden] = useState(isLinkBannerHidden)

  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), SEARCH_DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  const orders = useMemo(() => filterOrders(allOrders ?? [], search), [allOrders, search])
  const groups = useMemo(() => groupByColumn(orders), [orders])
  const currentColumn: BoardColumn = activeColumn ?? (groups.confirmed.length ? 'confirmed' : 'waiting')
  const selectedVersion = selectedId ? (allOrders ?? []).find((order) => order.id === selectedId)?.updated_at ?? null : null
  const newOrderPath = sellerPagePath(secret, 'new')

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

  const hasData = allOrders !== null && stats !== null
  const boardEmpty = hasData && (allOrders ?? []).length === 0
  const searchEmpty = hasData && !boardEmpty && orders.length === 0 && Boolean(search)
  const lastUpdatedText = lastUpdated
    ? t('sellerBoard.updatedAgo', { time: relativeTime(lastUpdated, new Date(Math.max(now, lastUpdated.getTime())), lang) })
    : null
  const subtitle = !hasData
    ? t('sellerBoard.subtitleLoading')
    : needsAction === 0
      ? t('sellerBoard.subtitleClear')
      : needsAction === 1
        ? t('sellerBoard.subtitleOne')
        : t('sellerBoard.subtitleMany', { count: needsAction })

  let content
  if (!hasData && (ordersLoading || !ordersError)) {
    content = <BoardSkeleton />
  } else if (!hasData || !stats) {
    content = <ErrorState message={t(`errors.${ordersError ?? 'unknown'}`)} onRetry={() => void reload()} />
  } else {
    content = (
      <>
        <section className="today-strip" aria-labelledby="today-title">
          <h2 className="visually-hidden" id="today-title">{t('sellerBoard.todayTitle')}</h2>
          <dl className="today-strip__tiles">
            <div className="today-strip__tile">
              <dt>{t('sellerBoard.ordersToday')}</dt>
              <dd className="today-strip__count">{new Intl.NumberFormat('en-PK').format(stats.orders_today)}</dd>
            </div>
            <div className="today-strip__tile">
              <dt>{t('sellerBoard.confirmedValue')}</dt>
              <dd><Money amount={stats.confirmed_value_today} /></dd>
            </div>
            <div className="today-strip__tile today-strip__tile--collect">
              <dt>{t('sellerBoard.toCollect')}</dt>
              <dd><Money amount={stats.pending_cod} /></dd>
            </div>
          </dl>
        </section>

        {boardEmpty ? (
          <div className="board-empty">
            <h2>{t('sellerBoard.boardEmptyTitle')}</h2>
            <p>{t('sellerBoard.boardEmptyDescription')}</p>
            <Link className="button button--primary" to={newOrderPath}>{t('sellerBoard.createFirst')}</Link>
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
    <div className="seller-page seller-board">
      <div className="seller-page__head">
        <div>
          <h1 className="seller-page__title">{t('sellerBoard.title')}</h1>
          <p className="seller-page__subtitle">{subtitle}</p>
        </div>
        {hasData && (
          <p className={`live-indicator${ordersError ? ' live-indicator--offline' : ''}`} aria-live="off">
            <span className="live-indicator__dot" aria-hidden="true" />
            <span>{ordersError ? t('sellerBoard.offline') : t('sellerBoard.live')}</span>
            {lastUpdatedText && <span className="live-indicator__time">· {lastUpdatedText}</span>}
          </p>
        )}
      </div>

      {!isEmbedded() && !linkSaved && !bannerHidden && (
        <div className="save-link-banner">
          <SellerLinkCard
            className="save-link-banner__card"
            onSavedChange={setLinkSaved}
            saved={linkSaved}
            secret={secret}
            whatsapp={shop.whatsapp}
          />
          <Button className="save-link-banner__hide" variant="ghost" onClick={() => {
            hideLinkBannerForSession()
            setBannerHidden(true)
          }}>
            {t('sellerBoard.hideBanner')}
          </Button>
        </div>
      )}

      {content}

      {selectedId && (
        <OrderDetailPanel
          autoWhatsApp={autoWhatsApp}
          key={selectedId}
          onChanged={() => void reload()}
          onClose={() => setSelectedId(null)}
          onDeleted={() => {
            setSelectedId(null)
            void reload()
          }}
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
          offerAutoOpen={tell.statusChange && !autoWhatsApp && !isEmbedded()}
          onAutoOpenEnabled={() => {
            setAutoWhatsApp(true)
          }}
          onClose={() => setTell(null)}
          shopName={shop.name}
          target={tell.target}
        />
      )}
    </div>
  )
}

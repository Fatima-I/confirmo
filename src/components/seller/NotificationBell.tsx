import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { FeedPopover, type FeedItem } from '../ui/FeedPopover.tsx'
import { Ltr } from '../ui/Ltr.tsx'
import { Template } from '../ui/Template.tsx'
import { useSeenMarker } from '../../hooks/useSeenMarker.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import type { TranslationKey } from '../../i18n/types.ts'
import { sellerSeenKey } from '../../lib/seenMarker.ts'
import { buildSellerFeed, readThreshold, type FeedKind } from '../../lib/sellerFeed.ts'
import { sellerPagePath } from '../../lib/sellerSession.ts'
import { openOrderState } from '../../lib/boardView.ts'

const KIND_KEYS: Record<FeedKind, TranslationKey> = {
  needsOk: 'feed.seller.needsOk',
  confirmed: 'feed.seller.confirmed',
  cancelled: 'feed.seller.cancelled',
  expired: 'feed.seller.expired',
  refused: 'feed.seller.refused',
  unreachable: 'feed.seller.unreachable',
  delivered: 'feed.seller.delivered',
}

/** Lines that name the customer, for orders without a name yet. */
const NO_NAME_KEYS: Partial<Record<FeedKind, TranslationKey>> = {
  needsOk: 'feed.seller.needsOkNoName',
  confirmed: 'feed.seller.confirmedNoName',
}

/** The seller's notification centre: a bell with an unread count and a feed derived from the order list. */
export function NotificationBell({ className = '' }: { className?: string }) {
  const t = useT()
  const navigate = useNavigate()
  const { orders, secret, shop } = useSeller()
  const [seen, markAllRead] = useSeenMarker(sellerSeenKey(shop.id))
  // Fixed for this visit, so "older than 24 hours" does not creep while the page stays open.
  const [firstVisitAt] = useState(() => Date.now())
  const threshold = readThreshold(seen, firstVisitAt)
  const feed = useMemo(() => buildSellerFeed(orders ?? []), [orders])

  const items: FeedItem[] = feed.map((entry) => ({
    id: entry.id,
    at: entry.at,
    unread: entry.time > threshold,
    content: (
      <Template
        text={t(entry.customerName ? KIND_KEYS[entry.kind] : NO_NAME_KEYS[entry.kind] ?? KIND_KEYS[entry.kind])}
        values={{ code: <Ltr className="feed-row__code">{entry.code}</Ltr>, name: <bdi>{entry.customerName ?? ''}</bdi> }}
      />
    ),
    onSelect: () => navigate(sellerPagePath(secret), { state: openOrderState(entry.orderId) }),
  }))
  const unread = items.filter((item) => item.unread).length

  return (
    <FeedPopover
      badge={unread > 0 ? <span aria-hidden="true" className="feed-count">{unread > 9 ? '9+' : unread}</span> : null}
      buttonClassName="icon-button notif-bell"
      buttonContent={<Bell aria-hidden="true" size={18} strokeWidth={1.75} />}
      buttonLabel={unread > 0 ? t('feed.seller.bellUnread', { count: unread }) : t('feed.seller.bell')}
      className={className}
      emptyText={t('feed.seller.empty')}
      items={items}
      onMarkAllRead={markAllRead}
      title={t('feed.seller.title')}
    />
  )
}

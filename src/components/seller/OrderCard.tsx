import { Check, Paperclip } from 'lucide-react'
import { Ltr } from '../ui/Ltr.tsx'
import { Money } from '../ui/Money.tsx'
import { Template } from '../ui/Template.tsx'
import { useLang, useT } from '../../i18n/hooks.ts'
import type { TranslationKey } from '../../i18n/types.ts'
import { expiryCountdown, itemCount, needsSellerOk } from '../../lib/board.ts'
import { relativeTime } from '../../lib/format.ts'
import { orderPaymentSplit } from '../../lib/payment.ts'
import { formatPkPhone } from '../../lib/phone.ts'
import type { SellerOrder } from '../../lib/types.ts'

interface OrderCardProps {
  order: SellerOrder
  now: number
  highlighted: boolean
  onOpen: (orderId: string) => void
  /** 'row' is the compact line of the desktop list view. */
  layout?: 'card' | 'row'
}

const COUNTDOWN_KEYS: Record<'days' | 'hours' | 'minutes', TranslationKey> = {
  days: 'sellerBoard.expiresInDays',
  hours: 'sellerBoard.expiresInHours',
  minutes: 'sellerBoard.expiresInMinutes',
}

function OrderRow({ highlighted, now, onOpen, order }: Omit<OrderCardProps, 'layout'>) {
  const t = useT()
  const { lang } = useLang()
  const split = orderPaymentSplit(order)
  const name = order.customer_name?.trim()
  const needsOk = needsSellerOk(order)
  const accepted = order.status === 'confirmed' && !needsOk

  return (
    <button
      className={`order-row order-row--${order.status}${needsOk ? ' order-row--needs-ok' : ''}${highlighted ? ' order-card--highlight' : ''}`}
      onClick={() => onOpen(order.id)}
      type="button"
    >
      <Ltr className="order-row__code">{order.code}</Ltr>
      <span className={`order-row__customer${name ? '' : ' order-row__muted'}`} dir="auto">
        {name || t('sellerBoard.waitingForCustomer')}
      </span>
      <span className={`order-row__city${order.city ? '' : ' order-row__muted'}`} dir="auto">
        {order.city || <span aria-label={t('sellerBoard.list.noCity')}>—</span>}
      </span>
      <Money amount={order.total} className="order-row__total" />
      <span className="order-row__pay">
        {split?.kind === 'cod' && <span className="chip">{t('sellerBoard.paymentCod')}</span>}
        {split?.kind === 'advance' && (
          <span className="chip chip--green">
            <Template text={t('sellerBoard.paymentAdvance')} values={{ amount: <Money amount={split.advance} /> }} />
          </span>
        )}
        {!split && <span className="order-row__muted" aria-label={t('sellerBoard.list.noPayment')}>—</span>}
      </span>
      <span className="order-row__status">
        {needsOk ? (
          <span className="chip chip--saffron chip--strong">{t('sellerBoard.needsOk')}</span>
        ) : (
          <span>{t(`status.seller.${order.status}` as TranslationKey)}</span>
        )}
        {accepted && (
          <span className="chip chip--accepted">
            <Check aria-hidden="true" size={14} strokeWidth={1.75} />
            {t('sellerBoard.acceptedMark')}
          </span>
        )}
      </span>
      <time className="order-row__time" dateTime={order.created_at}>{relativeTime(order.created_at, new Date(now), lang)}</time>
    </button>
  )
}

export function OrderCard({ layout = 'card', ...props }: OrderCardProps) {
  return layout === 'row' ? <OrderRow {...props} /> : <OrderCardBlock {...props} />
}

function OrderCardBlock({ highlighted, now, onOpen, order }: Omit<OrderCardProps, 'layout'>) {
  const t = useT()
  const { lang } = useLang()
  const count = itemCount(order)
  const split = orderPaymentSplit(order)
  const countdown = order.status === 'waiting' ? expiryCountdown(order.expires_at, now) : null
  const name = order.customer_name?.trim()
  const needsOk = needsSellerOk(order)
  const accepted = order.status === 'confirmed' && !needsOk

  return (
    <button
      className={`order-card order-card--${order.status}${needsOk ? ' order-card--needs-ok' : ''}${highlighted ? ' order-card--highlight' : ''}`}
      onClick={() => onOpen(order.id)}
      type="button"
    >
      <span className="order-card__top">
        <Ltr className="order-card__code">{order.code}</Ltr>
        <span className="order-card__time">
          {countdown ? (
            <span className={`order-card__countdown${countdown.unit === 'soon' || countdown.unit === 'minutes' ? ' order-card__countdown--urgent' : ''}`}>
              {countdown.unit === 'soon'
                ? t('sellerBoard.expiresSoon')
                : t(COUNTDOWN_KEYS[countdown.unit], { count: countdown.count })}
            </span>
          ) : (
            <time dateTime={order.updated_at}>{relativeTime(order.updated_at, new Date(now), lang)}</time>
          )}
        </span>
      </span>

      <span className={`order-card__name${name ? '' : ' order-card__name--pending'}`} dir="auto">
        {name || t('sellerBoard.waitingForCustomer')}
      </span>

      {(order.customer_phone || order.city) && (
        <span className="order-card__contact">
          {order.customer_phone && <Ltr className="order-card__phone">{formatPkPhone(order.customer_phone)}</Ltr>}
          {order.customer_phone && order.city && <span aria-hidden="true"> · </span>}
          {order.city && <span dir="auto">{order.city}</span>}
        </span>
      )}

      <span className="order-card__money">
        <span className="order-card__items">
          {t(count === 1 ? 'sellerBoard.itemsOne' : 'sellerBoard.itemsMany', { count })}
        </span>
        <Money amount={order.total} className="order-card__total" />
      </span>

      {(split || needsOk || accepted || order.status === 'unreachable' || order.repeat_count > 0 || order.has_screenshot) && (
        <span className="order-card__chips">
          {needsOk && <span className="chip chip--saffron chip--strong">{t('sellerBoard.needsOk')}</span>}
          {needsOk && split?.kind === 'advance' && (
            <span className="chip chip--ink">
              <Template text={t('sellerBoard.checkPayment')} values={{ amount: <Money amount={split.advance} /> }} />
            </span>
          )}
          {accepted && (
            <span className="chip chip--accepted">
              <Check aria-hidden="true" size={14} strokeWidth={1.75} />
              {t('sellerBoard.acceptedMark')}
            </span>
          )}
          {order.status === 'unreachable' && (
            <span className="chip chip--saffron">{t('sellerBoard.notAnswering')}</span>
          )}
          {split?.kind === 'cod' && <span className="chip">{t('sellerBoard.paymentCod')}</span>}
          {split?.kind === 'advance' && !needsOk && (
            <>
              <span className="chip chip--green">
                <Template text={t('sellerBoard.paymentAdvance')} values={{ amount: <Money amount={split.advance} /> }} />
              </span>
              {split.balance > 0 && (
                <span className="chip">
                  <Template text={t('sellerBoard.paymentBalance')} values={{ amount: <Money amount={split.balance} /> }} />
                </span>
              )}
            </>
          )}
          {order.repeat_count > 0 && (
            <span className="chip chip--ink">{t('sellerBoard.orderedTimes', { count: order.repeat_count + 1 })}</span>
          )}
          {order.has_screenshot && (
            <span className="chip chip--icon" title={t('sellerBoard.hasScreenshot')}>
              <Paperclip aria-hidden="true" size={15} strokeWidth={1.75} />
              <span className="visually-hidden">{t('sellerBoard.hasScreenshot')}</span>
            </span>
          )}
        </span>
      )}
    </button>
  )
}

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Printer } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '../../components/ui/Button.tsx'
import { ErrorState } from '../../components/ui/ErrorState.tsx'
import { LoadingState } from '../../components/ui/LoadingState.tsx'
import { Ltr } from '../../components/ui/Ltr.tsx'
import { Money } from '../../components/ui/Money.tsx'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import { ApiError, sellerGetOrder } from '../../lib/api.ts'
import { findCourier } from '../../lib/couriers.ts'
import { formatPkPhone } from '../../lib/phone.ts'
import { customerLinkFor, sellerPagePath } from '../../lib/sellerSession.ts'
import type { ApiErrorCode, SellerOrderDetail } from '../../lib/types.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'

/** Items that still fit the A6 slip; the rest are summed up in one line. */
const MAX_SLIP_ITEMS = 6

/** What the rider collects: the whole total for cash on delivery, the balance after an advance. */
function amountToCollect(order: SellerOrderDetail): number {
  if (order.payment_method === 'advance') return Math.max(0, order.total - order.advance_due)
  return order.total
}

/** /s/:secret/slip/:orderId: an A6 parcel slip, black on white, made for printing. */
export function ParcelSlipPage() {
  const t = useT()
  const { orderId = '' } = useParams()
  const { secret, shop } = useSeller()
  const [order, setOrder] = useState<SellerOrderDetail | null>(null)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await sellerGetOrder({ secret, order_id: orderId })
        if (!active) return
        setOrder(result)
        setError(null)
      } catch (reason) {
        if (active) setError(reason instanceof ApiError ? reason.code : 'unknown')
      }
    })
    return () => {
      active = false
    }
  }, [attempt, orderId, secret])

  // A6 page while this page is open only, so other pages keep their own print setup.
  useEffect(() => {
    const style = document.createElement('style')
    // A6 in millimetres first: browsers that do not know the A6 keyword drop it and keep 105mm × 148mm.
    style.textContent = '@page { size: 105mm 148mm; size: A6; margin: 6mm; }'
    document.head.append(style)
    return () => style.remove()
  }, [])

  usePageTitle(order
    ? t('pageTitles.slip', { code: order.code, shop: shop.name })
    : t('pageTitles.slipLoading', { shop: shop.name }))

  const toolbar = (
    <div className="slip-toolbar">
      <Link className="button button--ghost" to={sellerPagePath(secret)}>
        <ArrowLeft aria-hidden="true" className="slip-toolbar__back" size={18} strokeWidth={1.75} />
        {t('slip.back')}
      </Link>
      {order && (
        <Button onClick={() => window.print()}>
          <Printer aria-hidden="true" size={18} strokeWidth={1.75} />
          {t('slip.print')}
        </Button>
      )}
    </div>
  )

  if (!order) {
    return (
      <main className="slip-page">
        {toolbar}
        <div className="slip-page__state">
          {error
            ? <ErrorState message={t(`errors.${error}`)} onRetry={error === 'order_not_found' ? undefined : () => {
              setError(null)
              setAttempt((count) => count + 1)
            }} />
            : <LoadingState />}
        </div>
      </main>
    )
  }

  const collect = amountToCollect(order)
  const dispatch = [...order.events]
    .sort((first, second) => new Date(second.created_at).getTime() - new Date(first.created_at).getTime())
    .find((event) => event.status === 'dispatched' && (event.courier || event.tracking_number))
  const courier = dispatch?.courier ? findCourier(dispatch.courier) : undefined
  const courierName = courier ? t(courier.label) : dispatch?.courier ?? null
  const shownItems = order.items.slice(0, MAX_SLIP_ITEMS)
  const hiddenItems = order.items.length - shownItems.length

  return (
    <main className="slip-page">
      {toolbar}
      <article aria-label={t('slip.title')} className="slip">
        <header className="slip__head">
          {shop.logo && <img alt="" className="slip__logo" src={shop.logo} />}
          <span className="slip__shop" dir="auto">{shop.name}</span>
        </header>

        <div className="slip__code-row">
          <span className="slip__label">{t('slip.order')}</span>
          <Ltr className="slip__code">{order.code}</Ltr>
        </div>

        <section className="slip__to" aria-labelledby="slip-to">
          <h1 className="slip__label" id="slip-to">{t('slip.deliverTo')}</h1>
          <p className="slip__name" dir="auto">{order.customer_name ?? '—'}</p>
          {order.customer_phone && <Ltr className="slip__phone">{formatPkPhone(order.customer_phone)}</Ltr>}
          {order.address && <p className="slip__address" dir="auto">{order.address}</p>}
          {(order.area || order.city) && (
            <p className="slip__area" dir="auto">{[order.area, order.city].filter(Boolean).join(', ')}</p>
          )}
          {order.landmark && <p className="slip__landmark" dir="auto">{t('slip.landmark')}: {order.landmark}</p>}
          {order.customer_note && (
            <p className="slip__note" dir="auto">{t('slip.note')}: {order.customer_note}</p>
          )}
        </section>

        <div className="slip__middle">
          <div className={`slip__collect${collect > 0 ? '' : ' slip__collect--prepaid'}`}>
            {collect > 0 ? (
              <>
                <span className="slip__label">{t('slip.collect')}</span>
                <Money amount={collect} className="slip__amount" />
              </>
            ) : (
              <span className="slip__prepaid">{t('slip.prepaid')}</span>
            )}
          </div>
          <div className="slip__qr">
            <QRCodeSVG
              aria-label={t('slip.qrLabel')}
              bgColor="#FFFFFF"
              fgColor="#000000"
              level="M"
              marginSize={0}
              role="img"
              size={256}
              value={customerLinkFor(order.id)}
            />
          </div>
        </div>

        {(courierName || dispatch?.tracking_number) && (
          <p className="slip__courier">
            {courierName && <span dir="auto">{courierName}</span>}
            {courierName && dispatch?.tracking_number && <span aria-hidden="true"> · </span>}
            {dispatch?.tracking_number && <Ltr className="slip__tracking">{dispatch.tracking_number}</Ltr>}
          </p>
        )}

        {shownItems.length > 0 && (
          <ul className="slip__items">
            {shownItems.map((item, index) => (
              <li dir="auto" key={item.id ?? `${item.name}-${index}`}>
                {t('slip.itemLine', { name: item.option ? `${item.name} · ${item.option}` : item.name, quantity: item.quantity })}
              </li>
            ))}
            {hiddenItems > 0 && <li>{t('slip.moreItems', { count: hiddenItems })}</li>}
          </ul>
        )}

        <footer className="slip__foot">{t('slip.footer')}</footer>
      </article>
    </main>
  )
}

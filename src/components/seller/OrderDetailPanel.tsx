import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, MessageCircle, Phone, X } from 'lucide-react'
import { Button } from '../ui/Button.tsx'
import { Divider } from '../ui/Divider.tsx'
import { RiderTools } from './RiderTools.tsx'
import { ErrorState } from '../ui/ErrorState.tsx'
import { Field } from '../ui/Field.tsx'
import { LoadingState } from '../ui/LoadingState.tsx'
import { Ltr } from '../ui/Ltr.tsx'
import { Money } from '../ui/Money.tsx'
import { Sheet } from '../ui/Sheet.tsx'
import { Template } from '../ui/Template.tsx'
import { useToast } from '../ui/useToast.ts'
import { useLang, useT } from '../../i18n/hooks.ts'
import type { TranslationKey } from '../../i18n/types.ts'
import {
  ApiError,
  sellerAcceptOrder,
  sellerDeleteOrder,
  sellerGetOrder,
  sellerSetCustomerNote,
  sellerUpdateStatus,
} from '../../lib/api.ts'
import { copyText } from '../../lib/clipboard.ts'
import { COURIERS, findCourier } from '../../lib/couriers.ts'
import { formatDateTime } from '../../lib/format.ts'
import { orderPaymentSplit } from '../../lib/payment.ts'
import { formatPkPhone, normalizePkPhone, toWhatsAppNumber } from '../../lib/phone.ts'
import {
  buildTargetMessage,
  defaultMessageLanguage,
  formatMessageAmount,
  type TellCustomerTarget,
} from '../../lib/sellerMessages.ts'
import { customerLinkFor, sellerPagePath } from '../../lib/sellerSession.ts'
import type { ApiErrorCode, OrderStatus, SellerOrderDetail } from '../../lib/types.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'

type PanelAction = 'dispatch' | 'cancel' | 'reject' | 'delete' | null
type NoteState = 'idle' | 'saving' | 'saved' | 'error'
type SellerTransition = 'dispatched' | 'delivered' | 'cancelled'

const OTHER_COURIER = 'Other'

interface OrderDetailPanelProps {
  secret: string
  orderId: string
  /** Changes whenever the board sees a newer version of this order, so the panel reloads. */
  version: string | null
  onClose: () => void
  onChanged: () => void
  onDeleted: () => void
  /** Ask the seller whether to message the customer; statusChange is true right after a status change. */
  onTell: (target: TellCustomerTarget, statusChange: boolean) => void
  /** Open WhatsApp straight after a status change instead of asking. */
  autoWhatsApp: boolean
  shopName: string
}

function errorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown'
}

export function OrderDetailPanel({
  autoWhatsApp,
  onChanged,
  onClose,
  onDeleted,
  onTell,
  orderId,
  secret,
  shopName,
  version,
}: OrderDetailPanelProps) {
  const t = useT()
  const { lang } = useLang()
  const showToast = useToast()
  const [detail, setDetail] = useState<SellerOrderDetail | null>(null)
  const [loadError, setLoadError] = useState<ApiErrorCode | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [action, setAction] = useState<PanelAction>(null)
  const [pending, setPending] = useState<SellerTransition | 'accept' | 'delete' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [changedNotice, setChangedNotice] = useState(false)
  const [courierId, setCourierId] = useState('')
  const [otherCourier, setOtherCourier] = useState('')
  const [tracking, setTracking] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const [dispatchAttempted, setDispatchAttempted] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [acceptNote, setAcceptNote] = useState('')
  const [note, setNote] = useState('')
  const [savedNote, setSavedNote] = useState('')
  const [noteState, setNoteState] = useState<NoteState>('idle')
  const [screenshotOpen, setScreenshotOpen] = useState(false)
  const noteInitialized = useRef(false)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(async () => {
      try {
        const result = await sellerGetOrder({ secret, order_id: orderId })
        if (!active) return
        setDetail(result)
        setLoadError(null)
        if (!noteInitialized.current) {
          noteInitialized.current = true
          setNote(result.private_note ?? '')
          setSavedNote(result.private_note ?? '')
        }
      } catch (error) {
        if (active) setLoadError(errorCode(error))
      }
    })
    return () => {
      active = false
    }
  }, [orderId, reloadToken, secret, version])

  const reloadDetail = useCallback(() => setReloadToken((token) => token + 1), [])

  const titleId = 'order-detail-title'

  if (!detail) {
    return (
      <Sheet className="order-detail" labelledBy={titleId} onClose={onClose}>
        <div className="order-detail__head">
          <h2 id={titleId}>{t('sellerBoard.detail.title')}</h2>
          <button aria-label={t('sellerBoard.detail.close')} className="icon-button" onClick={onClose} type="button">
            <X aria-hidden="true" size={22} strokeWidth={1.75} />
          </button>
        </div>
        <div className="order-detail__body">
          {loadError ? (
            <ErrorState
              message={loadError === 'order_not_found' ? t('errors.order_not_found') : t(`errors.${loadError}`)}
              onRetry={loadError === 'order_not_found' ? undefined : reloadDetail}
            />
          ) : <LoadingState />}
        </div>
      </Sheet>
    )
  }

  const order = detail
  const split = orderPaymentSplit(order)
  const items = [...order.items].sort((first, second) => first.position - second.position)
  const events = [...order.events].sort((first, second) =>
    new Date(second.created_at).getTime() - new Date(first.created_at).getTime(),
  )
  const latestShipping = events.find((event) => event.courier || event.tracking_number)
  const phone = order.customer_phone ? normalizePkPhone(order.customer_phone) : null
  const waNumber = toWhatsAppNumber(phone)
  const mapsLink = order.lat !== null && order.lng !== null
    ? `https://www.google.com/maps?q=${order.lat},${order.lng}`
    : null
  const amountToCollect = split?.kind === 'advance' ? split.balance : order.total
  const fullAddress = [order.address, order.area].filter((part): part is string => Boolean(part?.trim())).join(', ')
  const customerLink = customerLinkFor(order.id)
  const needsOk = order.status === 'confirmed' && order.seller_accepted_at === null
  const paidAdvance = split?.kind === 'advance'
  const canAccept = !paidAdvance || Boolean(order.payment_screenshot)

  const tellTarget = (kind: TellCustomerTarget['kind'], extra: Partial<TellCustomerTarget> = {}): TellCustomerTarget => ({
    kind,
    orderId: order.id,
    code: order.code,
    customerName: order.customer_name,
    customerPhone: order.customer_phone,
    total: order.total,
    lang: order.lang,
    ...extra,
  })

  const resetForms = () => {
    setAction(null)
    setDispatchAttempted(false)
    setCourierId('')
    setOtherCourier('')
    setTracking('')
    setStatusNote('')
    setCancelReason('')
  }

  const openDispatch = () => {
    const previousCourier = order.status === 'unreachable' ? latestShipping?.courier ?? null : null
    const known = findCourier(previousCourier)
    setCourierId(previousCourier ? known?.id ?? OTHER_COURIER : '')
    setOtherCourier(previousCourier && !known ? previousCourier : '')
    setTracking(order.status === 'unreachable' ? latestShipping?.tracking_number ?? '' : '')
    setStatusNote('')
    setDispatchAttempted(false)
    setActionError(null)
    setAction('dispatch')
  }

  const courierName = courierId === OTHER_COURIER ? otherCourier.trim() : courierId
  const courierMissing = !courierId
  const otherCourierMissing = courierId === OTHER_COURIER && !otherCourier.trim()

  /**
   * Browsers only allow a new tab during the click itself, so with auto-WhatsApp on the tab is
   * opened before the request and pointed at WhatsApp once the change is saved.
   */
  const openWhatsAppWindow = (): Window | null => {
    if (!autoWhatsApp || !toWhatsAppNumber(order.customer_phone)) return null
    const opened = window.open('', '_blank')
    if (opened) opened.opener = null
    return opened
  }

  /** After a saved change: fill the pre-opened WhatsApp tab, or ask with the "Tell the customer?" sheet. */
  const tellAfterChange = (waWindow: Window | null, target: TellCustomerTarget) => {
    const waLink = waWindow
      ? buildWaLink(order.customer_phone, buildTargetMessage(t, target, shopName, defaultMessageLanguage(order.lang)))
      : null
    if (waWindow && waLink && !waWindow.closed) {
      waWindow.location.href = waLink
    } else {
      waWindow?.close()
      onTell(target, true)
    }
  }

  const orderChangedMeanwhile = () => {
    resetForms()
    setChangedNotice(true)
    reloadDetail()
    onChanged()
  }

  const acceptOrder = async () => {
    const waWindow = openWhatsAppWindow()
    setPending('accept')
    setActionError(null)
    setChangedNotice(false)
    try {
      await sellerAcceptOrder({ secret, order_id: order.id, note: acceptNote.trim() || null })
      resetForms()
      setAcceptNote('')
      reloadDetail()
      onChanged()
      showToast(t('sellerBoard.check.acceptedToast', { code: order.code }), 'success')
      tellAfterChange(waWindow, tellTarget('accepted', { paidAdvance }))
    } catch (error) {
      waWindow?.close()
      const code = errorCode(error)
      if (code === 'invalid_transition') {
        orderChangedMeanwhile()
      } else if (code === 'not_allowed') {
        setActionError(t('sellerBoard.check.notAllowed'))
      } else if (code === 'order_not_found') {
        onChanged()
        setActionError(t('errors.order_not_found'))
      } else {
        setActionError(t(`errors.${code}`))
      }
    } finally {
      setPending(null)
    }
  }

  const updateStatus = async (
    status: SellerTransition,
    extra: { note?: string | null; courier?: string | null; tracking_number?: string | null } = {},
  ) => {
    const waWindow = openWhatsAppWindow()
    setPending(status)
    setActionError(null)
    setChangedNotice(false)
    try {
      await sellerUpdateStatus({
        secret,
        order_id: order.id,
        status,
        note: extra.note ?? null,
        courier: extra.courier ?? null,
        tracking_number: extra.tracking_number ?? null,
      })
      resetForms()
      reloadDetail()
      onChanged()
      tellAfterChange(waWindow, tellTarget(status, { courier: extra.courier ?? null, tracking: extra.tracking_number ?? null }))
    } catch (error) {
      waWindow?.close()
      const code = errorCode(error)
      if (code === 'invalid_transition') {
        orderChangedMeanwhile()
      } else if (code === 'not_allowed') {
        // The server refuses to dispatch a confirmed order the seller has not accepted.
        resetForms()
        reloadDetail()
        onChanged()
        setActionError(t('sellerBoard.detail.acceptFirst'))
      } else if (code === 'order_not_found') {
        onChanged()
        setActionError(t('errors.order_not_found'))
      } else {
        setActionError(t(`errors.${code}`))
      }
    } finally {
      setPending(null)
    }
  }

  const submitDispatch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setDispatchAttempted(true)
    if (courierMissing || otherCourierMissing) return
    void updateStatus('dispatched', {
      courier: courierName,
      tracking_number: tracking.trim() || null,
      note: statusNote.trim() || null,
    })
  }

  const deleteOrder = async () => {
    setPending('delete')
    setActionError(null)
    try {
      await sellerDeleteOrder({ secret, order_id: order.id })
      showToast(t('sellerBoard.detail.deleted'), 'success')
      onDeleted()
    } catch (error) {
      const code = errorCode(error)
      if (code === 'order_not_found') {
        showToast(t('sellerBoard.detail.deleted'), 'success')
        onDeleted()
        return
      }
      setActionError(t(`errors.${code}`))
      setPending(null)
    }
  }

  const saveNote = async () => {
    if (!phone || note === savedNote || noteState === 'saving') return
    setNoteState('saving')
    try {
      const result = await sellerSetCustomerNote({ secret, phone, note })
      setSavedNote(result.note)
      setNoteState('saved')
    } catch {
      setNoteState('error')
    }
  }

  const copyWithToast = async (text: string, success: TranslationKey) => {
    const copied = await copyText(text)
    showToast(t(copied ? success : 'sellerBoard.detail.copyFailed'), copied ? 'success' : 'error')
  }

  const courierDetails = [
    order.customer_name && t('sellerBoard.detail.courierCopyName', { value: order.customer_name }),
    phone && t('sellerBoard.detail.courierCopyPhone', { value: formatPkPhone(phone) }),
    fullAddress && t('sellerBoard.detail.courierCopyAddress', { value: fullAddress }),
    order.city && t('sellerBoard.detail.courierCopyCity', { value: order.city }),
    order.landmark && t('sellerBoard.detail.courierCopyLandmark', { value: order.landmark }),
    order.customer_note && t('sellerBoard.detail.courierCopyNote', { value: order.customer_note }),
    t('sellerBoard.detail.courierCopyCollect', { value: formatMessageAmount(amountToCollect, t('common.rupees')) }),
    t('sellerBoard.detail.courierCopyOrder', { value: order.code }),
  ].filter((line): line is string => Boolean(line)).join('\n')

  const busy = pending !== null
  const status: OrderStatus = order.status

  return (
    <Sheet className="order-detail" labelledBy={titleId} onClose={onClose}>
      <div className="order-detail__head">
        <div className="order-detail__heading">
          <h2 id={titleId}>
            {t('sellerBoard.detail.title')} <Ltr className="order-detail__code">{order.code}</Ltr>
          </h2>
          <span className={`status-pill status-pill--${status}`}>{t(`status.seller.${status}` as TranslationKey)}</span>
          {needsOk && <span className="chip chip--saffron chip--strong">{t('sellerBoard.detail.needsOk')}</span>}
        </div>
        <button aria-label={t('sellerBoard.detail.close')} className="icon-button" onClick={onClose} type="button">
          <X aria-hidden="true" size={22} strokeWidth={1.75} />
        </button>
      </div>

      <div className="order-detail__body">
        {changedNotice && <p className="order-detail__notice" role="status">{t('sellerBoard.detail.changed')}</p>}
        {loadError && <ErrorState message={t(`errors.${loadError}`)} onRetry={reloadDetail} />}

        {needsOk && (
          <section className="order-detail__section order-check" aria-labelledby="detail-check">
            <h3 id="detail-check">{t('sellerBoard.check.title')}</h3>
            {split?.kind === 'advance' ? (
              <>
                {order.payment_screenshot ? (
                  <figure className="order-check__screenshot">
                    <img alt={t('sellerBoard.check.screenshotAlt')} src={order.payment_screenshot} />
                  </figure>
                ) : (
                  <p className="order-check__warning" role="note">{t('sellerBoard.check.noScreenshot')}</p>
                )}
                <p className="order-check__amount">
                  <Template text={t('sellerBoard.check.checkAmount')} values={{ amount: <Money amount={split.advance} /> }} />
                </p>
                <p className="order-check__line">
                  {t('sellerBoard.check.methodAdvance')}
                  {split.balance > 0 && (
                    <> <Template text={t('sellerBoard.check.balanceLater')} values={{ amount: <Money amount={split.balance} /> }} /></>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="order-check__amount">
                  <Template text={t('sellerBoard.check.methodCod')} values={{ amount: <Money amount={order.total} /> }} />
                </p>
                <p className="order-check__line">{t('sellerBoard.check.reviewAddress')}</p>
                {fullAddress || order.city ? (
                  <address className="order-check__address">
                    {order.customer_name && <strong dir="auto">{order.customer_name}</strong>}
                    {fullAddress && <span dir="auto">{fullAddress}</span>}
                    {order.city && <span dir="auto">{order.city}</span>}
                    {order.landmark && <span dir="auto">{t('sellerBoard.detail.landmark')}: {order.landmark}</span>}
                  </address>
                ) : <p className="order-detail__muted">{t('sellerBoard.check.noAddress')}</p>}
              </>
            )}

            {action === 'reject' ? (
              <div className="order-detail__inline-form order-detail__inline-form--danger">
                <p>{t('sellerBoard.check.rejectPrompt')}</p>
                <Field
                  id="reject-order-reason"
                  label={t('sellerBoard.check.rejectReason')}
                  dir="auto"
                  inputProps={{
                    maxLength: 300,
                    onChange: (event) => setCancelReason(event.target.value),
                    placeholder: t('sellerBoard.check.rejectReasonPlaceholder'),
                    value: cancelReason,
                  }}
                />
                <div className="order-detail__button-row">
                  <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>{t('sellerBoard.check.keep')}</Button>
                  <Button
                    variant="danger"
                    loading={pending === 'cancelled'}
                    disabled={busy && pending !== 'cancelled'}
                    onClick={() => void updateStatus('cancelled', { note: cancelReason.trim() || null })}
                  >
                    {t('sellerBoard.check.confirmReject')}
                  </Button>
                </div>
              </div>
            ) : (
              <>
                {canAccept && (
                  <Field
                    id="accept-note"
                    label={t('sellerBoard.check.note')}
                    dir="auto"
                    inputProps={{
                      maxLength: 300,
                      onChange: (event) => setAcceptNote(event.target.value),
                      placeholder: t(paidAdvance ? 'sellerBoard.check.notePlaceholder' : 'sellerBoard.check.notePlaceholderCod'),
                      value: acceptNote,
                    }}
                  />
                )}
                <div className="order-detail__button-row order-check__actions">
                  {canAccept && (
                    <Button
                      loading={pending === 'accept'}
                      disabled={busy && pending !== 'accept'}
                      onClick={() => void acceptOrder()}
                    >
                      {t(paidAdvance ? 'sellerBoard.check.acceptAdvance' : 'sellerBoard.check.accept')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setActionError(null)
                      setCancelReason('')
                      setAction('reject')
                    }}
                  >
                    {t('sellerBoard.check.reject')}
                  </Button>
                </div>
              </>
            )}
            {actionError && <p className="order-detail__error" role="alert">{actionError}</p>}
          </section>
        )}

        <section className="order-detail__section" aria-labelledby="detail-items">
          <h3 id="detail-items">{t('sellerBoard.detail.items')}</h3>
          <ul className="order-detail__items">
            {items.map((item, index) => (
              <li key={item.id ?? `${item.position}-${index}`}>
                <span dir="auto">
                  {item.option
                    ? t('customerOrder.itemLineWithOption', { quantity: item.quantity, name: item.name, option: item.option })
                    : t('customerOrder.itemLine', { quantity: item.quantity, name: item.name })}
                </span>
                <Money amount={item.quantity * item.unit_price} />
              </li>
            ))}
          </ul>
          <Divider />
          <dl className="order-detail__totals">
            <div><dt>{t('sellerBoard.detail.subtotal')}</dt><dd><Money amount={order.subtotal} /></dd></div>
            <div><dt>{t('sellerBoard.detail.delivery')}</dt><dd><Money amount={order.delivery_fee} /></dd></div>
            {order.discount > 0 && <div><dt>{t('sellerBoard.detail.discount')}</dt><dd><Money amount={order.discount} /></dd></div>}
            <div className="order-detail__grand-total"><dt>{t('common.total')}</dt><dd><Money amount={order.total} /></dd></div>
          </dl>
        </section>

        <section className="order-detail__section" aria-labelledby="detail-payment">
          <h3 id="detail-payment">{t('sellerBoard.detail.payment')}</h3>
          {split ? (
            <dl className="order-detail__totals">
              {split.kind === 'advance' ? (
                <>
                  <div><dt>{t('sellerBoard.detail.advance')}</dt><dd><Money amount={split.advance} /></dd></div>
                  {split.balance > 0 && <div><dt>{t('sellerBoard.detail.balance')}</dt><dd><Money amount={split.balance} /></dd></div>}
                </>
              ) : (
                <div><dt>{t('sellerBoard.detail.cod')}</dt><dd><Money amount={split.total} /></dd></div>
              )}
            </dl>
          ) : <p className="order-detail__muted">{t('sellerBoard.detail.notChosen')}</p>}

          {order.payment_screenshot && !needsOk && (
            <div className="order-detail__screenshot">
              {screenshotOpen ? (
                <figure>
                  <img alt={t('sellerBoard.detail.screenshotAlt')} src={order.payment_screenshot} />
                  <figcaption>
                    <Button variant="secondary" onClick={() => setScreenshotOpen(false)}>{t('sellerBoard.detail.closeScreenshot')}</Button>
                  </figcaption>
                </figure>
              ) : (
                <Button variant="secondary" onClick={() => setScreenshotOpen(true)}>{t('sellerBoard.detail.viewScreenshot')}</Button>
              )}
            </div>
          )}
        </section>

        <section className="order-detail__section" aria-labelledby="detail-customer">
          <h3 id="detail-customer">{t('sellerBoard.detail.customer')}</h3>
          {order.customer_name || phone || fullAddress ? (
            <address className="order-detail__address">
              {order.customer_name && <strong dir="auto">{order.customer_name}</strong>}
              {phone && <Ltr className="order-detail__phone">{formatPkPhone(phone)}</Ltr>}
              {fullAddress && <span dir="auto">{fullAddress}</span>}
              {order.city && <span dir="auto">{order.city}</span>}
              {order.landmark && <span dir="auto">{t('sellerBoard.detail.landmark')}: {order.landmark}</span>}
            </address>
          ) : <p className="order-detail__muted">{t('sellerBoard.detail.noCustomerYet')}</p>}
          {order.customer_note && (
            <div className="delivery-note">
              <p className="delivery-note__label">{t('sellerBoard.detail.customerNote')}</p>
              <p className="delivery-note__text" dir="auto">{order.customer_note}</p>
            </div>
          )}

          <div className="order-detail__contact-actions">
            {phone && (
              <a className="button button--secondary" href={`tel:${phone}`}>
                <Phone aria-hidden="true" size={18} strokeWidth={1.75} />
                {t('sellerBoard.detail.call')}
              </a>
            )}
            {waNumber && (
              <a className="button button--secondary" href={`https://wa.me/${waNumber}`} rel="noreferrer" target="_blank">
                <MessageCircle aria-hidden="true" size={18} strokeWidth={1.75} />
                {t('sellerBoard.detail.whatsapp')}
              </a>
            )}
            {mapsLink && (
              <a className="button button--secondary" href={mapsLink} rel="noreferrer" target="_blank">
                <MapPin aria-hidden="true" size={18} strokeWidth={1.75} />
                {t('sellerBoard.detail.openMaps')}
              </a>
            )}
            {phone && (
              <Link
                className="button button--secondary"
                to={`${sellerPagePath(secret, 'new')}?${new URLSearchParams({ phone }).toString()}`}
              >
                {t('sellerBoard.detail.repeatOrder')}
              </Link>
            )}
          </div>
          <div className="order-detail__copy-actions">
            {status !== 'waiting' && (
              <Button variant="secondary" onClick={() => void copyWithToast(courierDetails, 'sellerBoard.detail.courierCopied')}>
                {t('sellerBoard.detail.copyCourier')}
              </Button>
            )}
            <Button variant="secondary" onClick={() => void copyWithToast(customerLink, 'sellerBoard.detail.linkCopied')}>
              {t('sellerBoard.detail.copyLink')}
            </Button>
            {status === 'waiting' && (
              <Button variant="primary" onClick={() => onTell(tellTarget('reminder'), false)}>{t('sellerBoard.detail.remind')}</Button>
            )}
            {status === 'confirmed' && needsOk && (
              <Button variant="primary" onClick={() => onTell(tellTarget('confirmed'), false)}>{t('sellerBoard.detail.sendReceived')}</Button>
            )}
            {status === 'confirmed' && !needsOk && (
              <Button variant="primary" onClick={() => onTell(tellTarget('accepted', { paidAdvance }), false)}>
                {t('sellerBoard.detail.sendAccepted')}
              </Button>
            )}
          </div>
        </section>

        {phone && (
          <section className="order-detail__section">
            <Field
              as="textarea"
              id="detail-private-note"
              label={t('sellerBoard.detail.noteTitle')}
              hint={t('sellerBoard.detail.noteHint')}
              dir="auto"
              className="order-detail__note-field"
              inputProps={{
                maxLength: 500,
                onBlur: () => void saveNote(),
                onChange: (event) => {
                  setNote(event.target.value)
                  setNoteState('idle')
                },
                placeholder: t('sellerBoard.detail.notePlaceholder'),
                rows: 3,
                value: note,
              }}
            />
            <div className="order-detail__note-actions">
              <Button
                variant="secondary"
                disabled={note === savedNote}
                loading={noteState === 'saving'}
                onClick={() => void saveNote()}
              >
                {t('sellerBoard.detail.noteSave')}
              </Button>
              <span aria-live="polite" className={`order-detail__note-state order-detail__note-state--${noteState}`}>
                {noteState === 'saved' && t('sellerBoard.detail.noteSaved')}
                {noteState === 'error' && t('sellerBoard.detail.noteFailed')}
              </span>
            </div>
          </section>
        )}

        {status !== 'delivered' && status !== 'cancelled' && status !== 'expired' && status !== 'refused' && (
          <section className="order-detail__section order-detail__actions" aria-labelledby="detail-actions">
            <h3 id="detail-actions">{t('sellerBoard.detail.actions')}</h3>

            {needsOk ? (
              <p className="order-detail__muted">{t('sellerBoard.detail.acceptFirst')}</p>
            ) : action === 'dispatch' ? (
              <form className="order-detail__inline-form" noValidate onSubmit={submitDispatch}>
                <Field
                  as="select"
                  id="dispatch-courier"
                  label={t('sellerBoard.detail.courier')}
                  error={dispatchAttempted && courierMissing ? t('sellerBoard.detail.courierRequired') : undefined}
                  inputProps={{
                    onChange: (event) => setCourierId(event.target.value),
                    required: true,
                    value: courierId,
                  }}
                >
                  <option value="">{t('sellerBoard.detail.chooseCourier')}</option>
                  {COURIERS.map((courier) => (
                    <option key={courier.id} value={courier.id}>{t(courier.label)}</option>
                  ))}
                </Field>
                {courierId === OTHER_COURIER && (
                  <Field
                    id="dispatch-other-courier"
                    label={t('sellerBoard.detail.otherCourier')}
                    error={dispatchAttempted && otherCourierMissing ? t('sellerBoard.detail.otherCourierRequired') : undefined}
                    dir="auto"
                    inputProps={{
                      maxLength: 100,
                      onChange: (event) => setOtherCourier(event.target.value),
                      required: true,
                      value: otherCourier,
                    }}
                  />
                )}
                <Field
                  id="dispatch-tracking"
                  label={t('sellerBoard.detail.trackingNumber')}
                  dir="ltr"
                  inputProps={{
                    autoCapitalize: 'characters',
                    autoComplete: 'off',
                    maxLength: 100,
                    onChange: (event) => setTracking(event.target.value),
                    value: tracking,
                  }}
                />
                <Field
                  id="dispatch-note"
                  label={t('sellerBoard.detail.statusNote')}
                  dir="auto"
                  inputProps={{
                    maxLength: 300,
                    onChange: (event) => setStatusNote(event.target.value),
                    placeholder: t('sellerBoard.detail.statusNotePlaceholder'),
                    value: statusNote,
                  }}
                />
                <div className="order-detail__button-row">
                  <Button type="button" variant="ghost" disabled={busy} onClick={() => setAction(null)}>{t('sellerBoard.detail.back')}</Button>
                  <Button type="submit" loading={pending === 'dispatched'}>{t('sellerBoard.detail.saveDispatch')}</Button>
                </div>
              </form>
            ) : action === 'cancel' ? (
              <div className="order-detail__inline-form order-detail__inline-form--danger">
                <p>{t('sellerBoard.detail.cancelPrompt')}</p>
                <Field
                  id="cancel-order-reason"
                  label={t('sellerBoard.detail.cancelReason')}
                  dir="auto"
                  inputProps={{
                    maxLength: 300,
                    onChange: (event) => setCancelReason(event.target.value),
                    placeholder: t('sellerBoard.detail.cancelReasonPlaceholder'),
                    value: cancelReason,
                  }}
                />
                <div className="order-detail__button-row">
                  <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>{t('sellerBoard.detail.keepOrder')}</Button>
                  <Button
                    variant="danger"
                    loading={pending === 'cancelled'}
                    onClick={() => void updateStatus('cancelled', { note: cancelReason.trim() || null })}
                  >
                    {t('sellerBoard.detail.confirmCancel')}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="order-detail__status-buttons">
                {status === 'confirmed' && (
                  <Button disabled={busy} onClick={openDispatch}>{t('sellerBoard.detail.markDispatched')}</Button>
                )}
                {status === 'unreachable' && (
                  <Button disabled={busy} onClick={openDispatch}>{t('sellerBoard.detail.dispatchAgain')}</Button>
                )}
                {(status === 'dispatched' || status === 'unreachable') && (
                  <Button
                    variant={status === 'dispatched' ? 'primary' : 'secondary'}
                    disabled={busy && pending !== 'delivered'}
                    loading={pending === 'delivered'}
                    onClick={() => void updateStatus('delivered')}
                  >
                    {t('sellerBoard.detail.markDelivered')}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  className="order-detail__cancel"
                  disabled={busy}
                  onClick={() => {
                    setActionError(null)
                    setAction('cancel')
                  }}
                >
                  {t('sellerBoard.detail.cancelOrder')}
                </Button>
              </div>
            )}
          </section>
        )}

        {actionError && !needsOk && <p className="order-detail__error" role="alert">{actionError}</p>}

        {((status === 'confirmed' && !needsOk) || status === 'dispatched' || status === 'unreachable') && (
          <RiderTools code={order.code} orderId={order.id} />
        )}

        <section className="order-detail__section" aria-labelledby="detail-timeline">
          <h3 id="detail-timeline">{t('sellerBoard.detail.timeline')}</h3>
          {events.length === 0 ? (
            <p className="order-detail__muted">{t('sellerBoard.detail.timelineEmpty')}</p>
          ) : (
            <ol className="order-detail__timeline">
              {events.map((event, index) => (
                <li key={event.id ?? `${event.status}-${event.created_at}-${index}`}>
                  <div className="order-detail__event-head">
                    <strong>
                      {event.status === 'confirmed'
                        ? t(event.actor === 'seller' ? 'sellerBoard.detail.eventAccepted' : 'sellerBoard.detail.eventPlaced')
                        : t(`status.seller.${event.status}` as TranslationKey)}
                    </strong>
                    <time dateTime={event.created_at}>{formatDateTime(event.created_at, lang)}</time>
                  </div>
                  {event.note && <p dir="auto">{event.note}</p>}
                  {event.courier && (
                    <p>{t('sellerBoard.detail.eventCourier', {
                      courier: findCourier(event.courier) ? t(findCourier(event.courier)?.label ?? 'customerOrder.courierNames.other') : event.courier,
                    })}</p>
                  )}
                  {event.tracking_number && (
                    <p>{t('sellerBoard.detail.eventTracking')} <Ltr className="order-detail__tracking">{event.tracking_number}</Ltr></p>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="order-detail__danger-zone">
          {action === 'delete' ? (
            <div className="order-detail__inline-form order-detail__inline-form--danger">
              <p>{t('sellerBoard.detail.deletePrompt')}</p>
              <div className="order-detail__button-row">
                <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>{t('sellerBoard.detail.keepIt')}</Button>
                <Button variant="danger" loading={pending === 'delete'} onClick={() => void deleteOrder()}>
                  {t('sellerBoard.detail.confirmDelete')}
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="order-detail__delete"
              disabled={busy}
              onClick={() => {
                setActionError(null)
                setAction('delete')
              }}
            >
              {t('sellerBoard.detail.deleteOrder')}
            </Button>
          )}
        </section>
      </div>
    </Sheet>
  )
}

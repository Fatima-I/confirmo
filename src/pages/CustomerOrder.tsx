import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell.tsx'
import { PaymentAccountCards } from '../components/PaymentAccountCards.tsx'
import { Button } from '../components/ui/Button.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { Field } from '../components/ui/Field.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp, type StampTone } from '../components/ui/Stamp.tsx'
import { Template } from '../components/ui/Template.tsx'
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts'
import { useLang, useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import {
  customerCancelOrder,
  customerConfirmOrder,
  getOrderPublic,
  ApiError,
} from '../lib/api.ts'
import { shopTextColour } from '../lib/color.ts'
import { customerNotificationFor, type SeenOrderState } from '../lib/customerNotify.ts'
import { isEmbedded } from '../lib/embed.ts'
import { enable, isEnabled, isSupported, notify, permission } from '../lib/notify.ts'
import { findCourier } from '../lib/couriers.ts'
import { formatDateTime, relativeTime } from '../lib/format.ts'
import { acceptedMethods, advanceAmount, balanceAmount, orderPaymentSplit } from '../lib/payment.ts'
import { paymentAccountsOf } from '../lib/paymentMethods.ts'
import { formatPkPhone, isValidPkPhone, normalizePkPhone } from '../lib/phone.ts'
import type { ApiErrorCode, OrderEvent, OrderStatus, PaymentMethod, PublicOrder } from '../lib/types.ts'
import { buildWaLink } from '../lib/whatsapp.ts'
import { useToast } from '../components/ui/useToast.ts'
import { usePageTitle } from '../hooks/usePageTitle.ts'
import { BRAND_NAME } from '../config/brand.ts'
import { MadeWithFooter, MadeWithPrintLine } from '../components/customer/MadeWith.tsx'
import { FeedPopover, type FeedItem } from '../components/ui/FeedPopover.tsx'
import { useSeenMarker } from '../hooks/useSeenMarker.ts'
import { customerSeenKey } from '../lib/seenMarker.ts'
import { clearCustomerMemory, loadCustomerMemory, saveCustomerMemory, type CustomerMemoryField } from '../lib/customerMemory.ts'

const CITY_OPTIONS = [
  ['karachi', 'Karachi'],
  ['lahore', 'Lahore'],
  ['islamabad', 'Islamabad'],
  ['rawalpindi', 'Rawalpindi'],
  ['faisalabad', 'Faisalabad'],
  ['multan', 'Multan'],
  ['peshawar', 'Peshawar'],
  ['quetta', 'Quetta'],
  ['sialkot', 'Sialkot'],
  ['gujranwala', 'Gujranwala'],
  ['hyderabad', 'Hyderabad'],
  ['bahawalpur', 'Bahawalpur'],
  ['sargodha', 'Sargodha'],
  ['sukkur', 'Sukkur'],
  ['larkana', 'Larkana'],
  ['mardan', 'Mardan'],
  ['abbottabad', 'Abbottabad'],
  ['gujrat', 'Gujrat'],
  ['sahiwal', 'Sahiwal'],
  ['jhelum', 'Jhelum'],
  ['sheikhupura', 'Sheikhupura'],
  ['rahimYarKhan', 'Rahim Yar Khan'],
  ['mirpurAjk', 'Mirpur AJK'],
  ['muzaffarabad', 'Muzaffarabad'],
  ['gilgit', 'Gilgit'],
] as const

/** Longest delivery note the server accepts. */
const DELIVERY_NOTE_MAX = 300

type FieldName = 'name' | 'phone' | 'city' | 'area' | 'address' | 'consent'
type GeoError = 'denied' | 'unsupported' | 'failed' | null
const RASTER_IMAGE_TYPES = new Set([
  'image/avif',
  'image/bmp',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
])

const PAKKA_SHOWN_PREFIX = 'confirmo.pakkaShown.'

/** The PAKKA stamp slams in once per order and browser session; after that it shows still. */
function wasPakkaShown(orderId: string): boolean {
  try {
    return window.sessionStorage.getItem(PAKKA_SHOWN_PREFIX + orderId) === '1'
  } catch {
    return false
  }
}

function markPakkaShown(orderId: string) {
  try {
    window.sessionStorage.setItem(PAKKA_SHOWN_PREFIX + orderId, '1')
  } catch {
    // Without storage the stamp may slam again on the next visit; nothing else depends on it.
  }
}

function cityFormValue(value: string | null): { city: string; otherCity: string } {
  if (!value) return { city: '', otherCity: '' }
  const found = CITY_OPTIONS.find(([, city]) => city.toLocaleLowerCase() === value.toLocaleLowerCase())
  return found
    ? { city: found[1], otherCity: '' }
    : { city: '__other__', otherCity: value }
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Fall back to the selection-based copy for browsers that deny clipboard access.
    }
  }
  try {
    return copyWithSelection(text)
  } catch {
    return false
  }
}

function copyWithSelection(text: string): boolean {
  const input = document.createElement('textarea')
  input.value = text
  input.setAttribute('readonly', '')
  input.style.position = 'fixed'
  input.style.opacity = '0'
  document.body.append(input)
  input.select()
  const copied = document.execCommand('copy')
  input.remove()
  return copied
}

async function compressScreenshot(file: File): Promise<string> {
  if (!RASTER_IMAGE_TYPES.has(file.type)) throw new Error('not_image')
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = objectUrl
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('image_load_failed'))
    })

    const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas_unavailable')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const dataUrl = canvas.toDataURL('image/jpeg', 0.7)
    if (dataUrl.length >= 600_000) throw new Error('image_too_large')
    return dataUrl
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function OrderReceipt({
  order,
  stamp,
  stampTone,
  animateStamp,
  onCopyAccount,
}: {
  order: PublicOrder
  stamp: string | null
  stampTone: StampTone
  animateStamp: boolean
  onCopyAccount?: (value: string) => void
}) {
  const t = useT()
  const receiptAccounts = paymentAccountsOf(order.shop.payment)
  const items = [...order.items].sort((a, b) => a.position - b.position)
  const paymentSplit = order.status === 'waiting' ? null : orderPaymentSplit(order)
  return (
    <Paper as="article" receipt className="customer-order__receipt" aria-label={t('customerOrder.receiptHeading')}>
      <div className="customer-order__receipt-head">
        <div>
          <p className="customer-order__receipt-shop" style={{ color: shopTextColour(order.shop.color) }}>{order.shop.name}</p>
          <p className="customer-order__receipt-label">{t('customerOrder.receiptHeading')}</p>
          <p className="customer-order__code-label">{t('customerOrder.orderCode')}</p>
          <Ltr className="customer-order__code">{order.code}</Ltr>
        </div>
        {stamp && <Stamp key={stamp} text={stamp} tone={stampTone} animate={animateStamp} />}
      </div>
      <div className="customer-order__items">
        {items.map((item, index) => (
          <div className="customer-order__item" key={item.id ?? `${item.position}-${index}`}>
            <div className="customer-order__item-copy">
              <span>{t(
                item.option ? 'customerOrder.itemLineWithOption' : 'customerOrder.itemLine',
                item.option
                  ? { quantity: item.quantity, name: item.name, option: item.option }
                  : { quantity: item.quantity, name: item.name },
              )}</span>
              <small><Money amount={item.unit_price} /> {t('customerOrder.each')}</small>
            </div>
            <Money className="customer-order__line-total" amount={item.quantity * item.unit_price} />
          </div>
        ))}
      </div>
      <div className="customer-order__totals">
        <div><span>{t('customerOrder.subtotal')}</span><Money amount={order.subtotal} /></div>
        <div><span>{t('customerOrder.delivery')}</span><Money amount={order.delivery_fee} /></div>
        {order.discount > 0 && <div><span>{t('customerOrder.discount')}</span><Money amount={order.discount} /></div>}
        <div className="customer-order__grand-total">
          <strong>{t('common.total')}</strong>
          <Money amount={order.total} />
        </div>
      </div>
      {paymentSplit && (
        <dl className="customer-order__payment-summary" aria-label={t('customerOrder.paymentTitle')}>
          {paymentSplit.kind === 'advance' ? (
            <>
              <div><dt>{t('customerOrder.summaryAdvance')}</dt><dd><Money amount={paymentSplit.advance} /></dd></div>
              {paymentSplit.balance > 0 && (
                <div><dt>{t('customerOrder.summaryBalance')}</dt><dd><Money amount={paymentSplit.balance} /></dd></div>
              )}
            </>
          ) : (
            <div><dt>{t('customerOrder.summaryCod')}</dt><dd><Money amount={paymentSplit.total} /></dd></div>
          )}
        </dl>
      )}
      {paymentSplit?.kind === 'advance' && order.status === 'confirmed' && receiptAccounts.length > 0 && (
        <section className="customer-order__receipt-accounts" aria-labelledby="receipt-accounts-title">
          <p className="customer-order__receipt-accounts-title" id="receipt-accounts-title">{t('customerOrder.payToTitle')}</p>
          <PaymentAccountCards accounts={receiptAccounts} onCopy={onCopyAccount} />
        </section>
      )}
      {order.customer_note && (
        <p className="customer-order__receipt-note">
          {t('customerOrder.deliveryNoteLabel')} <span dir="auto">{order.customer_note}</span>
        </p>
      )}
      <MadeWithPrintLine />
    </Paper>
  )
}

function CustomerLoading() {
  const t = useT()
  return (
    <AppShell className="customer-order-page" footer={<MadeWithFooter />}>
      <section className="customer-order__skeleton" role="status" aria-label={t('customerOrder.loading')}>
        <span />
        <span />
        <span />
        <span />
      </section>
    </AppShell>
  )
}

function CustomerOrderContent({ orderId }: { orderId: string }) {
  const t = useT()
  const { lang, setLang } = useLang()
  const showToast = useToast()
  const languageInitialized = useRef(false)
  const formInitialized = useRef(false)
  const [signalKey, setSignalKey] = useState<string | null>(null)
  const [orderOverride, setOrderOverride] = useState<PublicOrder | null>(null)
  const [forceExpired, setForceExpired] = useState(false)
  const [justConfirmed, setJustConfirmed] = useState(false)

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [otherCity, setOtherCity] = useState('')
  const [area, setArea] = useState('')
  const [address, setAddress] = useState('')
  const [landmark, setLandmark] = useState('')
  const [deliveryNote, setDeliveryNote] = useState('')
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null)
  const [geoError, setGeoError] = useState<GeoError>(null)
  const [gettingLocation, setGettingLocation] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null)
  const [screenshot, setScreenshot] = useState<string | null>(null)
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null)
  const [screenshotError, setScreenshotError] = useState<'images' | 'large' | 'failed' | null>(null)
  const [processingScreenshot, setProcessingScreenshot] = useState(false)
  const [consented, setConsented] = useState(false)
  const [updatesSeen, markUpdatesRead] = useSeenMarker(customerSeenKey(orderId))
  /** Fields filled from the customer's last order on this device. */
  const [prefilled, setPrefilled] = useState<CustomerMemoryField[]>([])
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [confirmError, setConfirmError] = useState<ApiErrorCode | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState<ApiErrorCode | null>(null)

  const loadOrder = useCallback(async () => {
    const result = await getOrderPublic({ order_id: orderId })
    setSignalKey(result.signal_key)
    setOrderOverride(null)
    if (!languageInitialized.current) {
      languageInitialized.current = true
      // In the /demo frame the demo header's language toggle drives this page, so keep the stored language.
      if (!isEmbedded()) setLang(result.lang)
    }
    if (!formInitialized.current) {
      formInitialized.current = true
      const initialCity = cityFormValue(result.city)
      setName(result.customer_name ?? '')
      setPhone(result.customer_phone ? formatPkPhone(result.customer_phone) : '')
      setCity(initialCity.city)
      setOtherCity(initialCity.otherCity)
      setArea(result.area ?? '')
      setAddress(result.address ?? '')
      setLandmark(result.landmark ?? '')
      setDeliveryNote(result.customer_note ?? '')
      if (result.lat !== null && result.lng !== null) setLocation({ lat: result.lat, lng: result.lng })
      const methods = acceptedMethods(result.shop)
      setPaymentMethod(result.payment_method && methods.includes(result.payment_method) ? result.payment_method : methods[0])
      // The consent is the customer's own choice for each order: never ticked in advance.
      setConsented(result.status === 'waiting' ? false : result.consented)

      // A new order link: fill empty fields from the customer's last order on this device.
      // The seller's own phone number on the order still wins. Never inside the /demo frame.
      const memory = result.status === 'waiting' && !isEmbedded() ? loadCustomerMemory() : null
      if (memory) {
        const filled: CustomerMemoryField[] = []
        if (!result.customer_name && memory.name) {
          setName(memory.name)
          filled.push('name')
        }
        if (!result.customer_phone && memory.phone) {
          setPhone(formatPkPhone(memory.phone))
          filled.push('phone')
        }
        if (!result.city && memory.city) {
          const savedCity = cityFormValue(memory.city)
          setCity(savedCity.city)
          setOtherCity(savedCity.otherCity)
          filled.push('city')
        }
        if (!result.area && memory.area) {
          setArea(memory.area)
          filled.push('area')
        }
        if (!result.address && memory.address) {
          setAddress(memory.address)
          filled.push('address')
        }
        if (!result.landmark && memory.landmark) {
          setLandmark(memory.landmark)
          filled.push('landmark')
        }
        setPrefilled(filled)
      }
    }
    return result
  }, [orderId, setLang])

  const { data, error, lastUpdated, loading, reload } = useLiveRefresh(loadOrder, signalKey)
  const [notifyOn, setNotifyOn] = useState(isEnabled)
  const [notifyBlocked, setNotifyBlocked] = useState(() => permission() === 'denied')
  const [enablingNotify, setEnablingNotify] = useState(false)
  const seenRef = useRef<SeenOrderState | null>(null)

  // Tell a customer who looked away (hidden tab) when the shop accepts, dispatches, delivers or cancels.
  useEffect(() => {
    if (!data) return
    const previous = seenRef.current
    seenRef.current = { status: data.status, accepted: data.accepted }
    if (!previous || !notifyOn) return
    const message = customerNotificationFor(previous, data, orderId)
    if (message) notify(message)
  }, [data, notifyOn, orderId])
  const order = orderOverride ?? data
  usePageTitle(order
    ? t('pageTitles.customer', { code: order.code, shop: order.shop.name })
    : t('pageTitles.customerLoading', { app: BRAND_NAME }), { noindex: true })
  const activeStatus: OrderStatus | null = forceExpired ? 'expired' : order?.status ?? null
  const showsPakka = activeStatus === 'confirmed' && order?.accepted === true
  // Decided once, the first time this page sees the accepted order: slam it in, or show it still if it was already shown.
  const [pakkaSlam, setPakkaSlam] = useState<'unknown' | 'slam' | 'still'>('unknown')
  if (showsPakka && pakkaSlam === 'unknown') setPakkaSlam(wasPakkaShown(orderId) ? 'still' : 'slam')
  useEffect(() => {
    if (pakkaSlam === 'slam') markPakkaShown(orderId)
  }, [orderId, pakkaSlam])
  const fieldError = (field: FieldName) => attempted || touched[field] === true
  const cityValue = city === '__other__' ? otherCity.trim() : city.trim()
  const nameValid = name.trim().length > 0
  const phoneValid = isValidPkPhone(phone)
  const cityValid = cityValue.length > 0
  const areaValid = area.trim().length > 0
  const addressValid = address.trim().length > 0
  const methods = order ? acceptedMethods(order.shop) : []
  const selectedMethod: PaymentMethod | null = paymentMethod && methods.includes(paymentMethod)
    ? paymentMethod
    : methods.length === 1 ? methods[0] : null
  const screenshotMissing = selectedMethod === 'advance' && !screenshot
  const formValid = nameValid && phoneValid && cityValid && areaValid && addressValid && Boolean(selectedMethod)
    && !screenshotMissing && consented

  if (error instanceof ApiError && error.code === 'order_not_found') {
    return <AppShell className="customer-order-page" footer={<MadeWithFooter />}><ErrorState message={t('errors.order_not_found')} /></AppShell>
  }
  if (!order && loading) return <CustomerLoading />
  if (!order && error) {
    const message = error instanceof ApiError ? t(`errors.${error.code}`) : t('errors.unknown')
    return <AppShell className="customer-order-page" footer={<MadeWithFooter />}><ErrorState message={message} onRetry={() => void reload()} /></AppShell>
  }
  if (!order) {
    return <AppShell className="customer-order-page" footer={<MadeWithFooter />}><ErrorState message={t('errors.order_not_found')} /></AppShell>
  }

  const isWaiting = activeStatus === 'waiting'
  const isAdvanceOrder = order.payment_method === 'advance'
  const awaitingAcceptance = activeStatus === 'confirmed' && !order.accepted
  const introTitle = activeStatus === 'confirmed'
    ? t(order.accepted ? 'customerOrder.acceptedTitle' : 'customerOrder.placedTitle')
    : t(`status.customer.${activeStatus ?? order.status}` as TranslationKey)
  const introDetail = activeStatus === 'confirmed'
    ? order.accepted
      ? t('customerOrder.acceptedDetail', { shop: order.shop.name })
      : t(isAdvanceOrder ? 'customerOrder.placedDetailAdvance' : 'customerOrder.placedDetail', { shop: order.shop.name })
    : t(`customerOrder.statusDetails.${activeStatus ?? order.status}` as TranslationKey)
  // PAKKA (red) only once the seller accepted; before that the order is only RECEIVED (saffron).
  const stampText = awaitingAcceptance
    ? t('customerOrder.stampReceived')
    : showsPakka
      ? t('customerOrder.stampConfirmed')
      : activeStatus === 'dispatched'
        ? t('customerOrder.stampDispatched')
        : activeStatus === 'delivered'
          ? t('customerOrder.stampDelivered')
          : null
  const stampTone: StampTone = awaitingAcceptance ? 'saffron' : showsPakka ? 'red' : 'green'
  const animateStamp = awaitingAcceptance ? justConfirmed : showsPakka && pakkaSlam === 'slam'
  const shouldShowConfirmButton = formValid && !processingScreenshot
  const disabledReason: TranslationKey | null = processingScreenshot
    ? 'customerOrder.confirmReasonScreenshot'
    : !nameValid
      ? 'customerOrder.confirmReasonName'
      : !phoneValid
        ? 'customerOrder.confirmReasonPhone'
        : !cityValid
          ? 'customerOrder.confirmReasonCity'
          : !areaValid
            ? 'customerOrder.confirmReasonArea'
            : !addressValid
              ? 'customerOrder.confirmReasonAddress'
              : !selectedMethod
                ? 'customerOrder.confirmReasonPayment'
                : screenshotMissing
                  ? 'customerOrder.confirmReasonScreenshotMissing'
                  : !consented
                  ? 'customerOrder.confirmReasonConsent'
                  : null

  const clearSavedDetails = () => {
    clearCustomerMemory()
    for (const field of prefilled) {
      if (field === 'name') setName('')
      else if (field === 'phone') setPhone('')
      else if (field === 'city') {
        setCity('')
        setOtherCity('')
      } else if (field === 'area') setArea('')
      else if (field === 'address') setAddress('')
      else setLandmark('')
    }
    setPrefilled([])
    showToast(t('customerOrder.savedDetailsCleared'), 'info')
  }

  const confirmOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempted(true)
    setConfirmError(null)
    if (!formValid || !selectedMethod || processingScreenshot) return
    const normalizedPhone = normalizePkPhone(phone)
    if (!normalizedPhone) return
    setConfirming(true)
    try {
      const updated = await customerConfirmOrder({
        order_id: orderId,
        name: name.trim(),
        phone: normalizedPhone,
        city: cityValue,
        area: area.trim(),
        address: address.trim(),
        landmark: landmark.trim() || null,
        lat: location?.lat ?? null,
        lng: location?.lng ?? null,
        payment_method: selectedMethod,
        screenshot: selectedMethod === 'advance' ? screenshot : null,
        consented,
        lang,
        note: deliveryNote.trim() || null,
      })
      if (!isEmbedded()) {
        saveCustomerMemory({
          name: name.trim(),
          phone: normalizedPhone,
          city: cityValue,
          area: area.trim(),
          address: address.trim(),
          landmark: landmark.trim(),
        })
      }
      setPrefilled([])
      setJustConfirmed(true)
      setForceExpired(false)
      setOrderOverride(updated)
      void reload()
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'unknown'
      if (code === 'order_expired') {
        setForceExpired(true)
        void reload()
      } else if (code === 'invalid_transition') {
        await reload()
      } else {
        setConfirmError(code)
      }
    } finally {
      setConfirming(false)
    }
  }

  const turnOnNotifications = async () => {
    setEnablingNotify(true)
    const result = await enable()
    setEnablingNotify(false)
    setNotifyOn(result === 'granted')
    setNotifyBlocked(result === 'denied')
    if (result === 'granted') showToast(t('customerOrder.notifyOn', { shop: order.shop.name }), 'success')
  }

  const markTouched = (field: FieldName) => setTouched((current) => ({ ...current, [field]: true }))

  const requestLocation = () => {
    setGeoError(null)
    if (!navigator.geolocation) {
      setGeoError('unsupported')
      return
    }
    setGettingLocation(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocation({ lat: coords.latitude, lng: coords.longitude })
        setGeoError(null)
        setGettingLocation(false)
      },
      (geoFailure) => {
        setGeoError(geoFailure.code === geoFailure.PERMISSION_DENIED ? 'denied' : 'failed')
        setGettingLocation(false)
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  const removeScreenshot = () => {
    setScreenshot(null)
    setScreenshotPreview(null)
    setScreenshotError(null)
  }

  const chooseScreenshot = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (!RASTER_IMAGE_TYPES.has(file.type)) {
      setScreenshotError('images')
      return
    }
    setProcessingScreenshot(true)
    setScreenshotError(null)
    try {
      const dataUrl = await compressScreenshot(file)
      setScreenshot(dataUrl)
      setScreenshotPreview(dataUrl)
    } catch (reason) {
      setScreenshot(null)
      setScreenshotPreview(null)
      setScreenshotError(reason instanceof Error && reason.message === 'image_too_large' ? 'large' : 'failed')
    } finally {
      setProcessingScreenshot(false)
    }
  }

  const handleCopy = async (text: string, successMessage = t('common.copied')) => {
    if (await copyText(text)) showToast(successMessage, 'success')
    else showToast(t('customerOrder.copyFailed'), 'error')
  }

  const cancelOrder = async () => {
    setCancelling(true)
    setCancelError(null)
    try {
      const updated = await customerCancelOrder({ order_id: orderId, note: cancelReason.trim() || null })
      setOrderOverride(updated)
      setCancelOpen(false)
      setCancelReason('')
      void reload()
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : 'unknown'
      if (code === 'order_expired') {
        setForceExpired(true)
        setCancelOpen(false)
        void reload()
      } else if (code === 'invalid_transition') {
        await reload()
      } else {
        setCancelError(code)
      }
    } finally {
      setCancelling(false)
    }
  }

  const shareOrder = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: t('customerOrder.shareTitle', { code: order.code }), url: window.location.href })
      } catch (reason) {
        if (reason instanceof Error && reason.name !== 'AbortError') showToast(t('customerOrder.shareFailed'), 'error')
      }
    } else {
      await handleCopy(window.location.href)
    }
  }

  const sendConfirmationOnWhatsApp = () => {
    const formatAmount = (amount: number) =>
      new Intl.NumberFormat(lang === 'ur' ? 'ur-PK' : 'en-PK', { maximumFractionDigits: 0 }).format(amount)
    const split = orderPaymentSplit(order)
    const paymentLine = split?.kind === 'advance'
      ? `${split.balance > 0
        ? t('customerOrder.messagePaymentAdvance', { advance: formatAmount(split.advance), balance: formatAmount(split.balance) })
        : t('customerOrder.messagePaymentAdvanceFull', { advance: formatAmount(split.advance) })} ${order.has_screenshot ? t('customerOrder.messageScreenshotUploaded') : ''}`.trim()
      : split?.kind === 'cod'
        ? t('customerOrder.messagePaymentCod', { total: formatAmount(split.total) })
        : ''
    const message = t('customerOrder.confirmedMessage', {
      code: order.code,
      name: name.trim() || order.customer_name || '',
      total: formatAmount(order.total),
      payment: paymentLine,
    }).trim()
    const link = buildWaLink(order.shop.whatsapp, message)
    if (!link) showToast(t('errors.unknown'), 'error')
    // A framed page cannot show WhatsApp, so the demo opens it in a new tab, and only on this tap.
    else if (isEmbedded()) window.open(link, '_blank', 'noopener,noreferrer')
    else window.location.assign(link)
  }

  const fieldErrorMessage = (field: FieldName): string | undefined => {
    if (!fieldError(field)) return undefined
    if (field === 'name' && !nameValid) return t('customerOrder.nameRequired')
    if (field === 'phone' && !phone.trim()) return t('customerOrder.phoneRequired')
    if (field === 'phone' && !phoneValid) return t('customerOrder.phoneInvalid')
    if (field === 'city' && !cityValid) return t('customerOrder.cityRequired')
    if (field === 'area' && !areaValid) return t('customerOrder.areaRequired')
    if (field === 'address' && !addressValid) return t('customerOrder.addressRequired')
    if (field === 'consent' && !consented) return t('customerOrder.consentRequired')
    return undefined
  }

  const paymentAccounts = paymentAccountsOf(order.shop.payment)

  const advancePercent = order.shop.advance_percent
  const advanceNow = advanceAmount(order.total, advancePercent)
  const advanceLater = balanceAmount(order.total, advancePercent)
  const methodCopy = (method: PaymentMethod) => (
    <span className="customer-order__payment-copy">
      <span className="customer-order__payment-name">
        {t(method === 'cod' ? 'customerOrder.cashOnDelivery' : 'customerOrder.advancePayment')}
      </span>
      {method === 'cod' ? (
        <span className="customer-order__payment-detail">
          <Template text={t('customerOrder.codCardDetail')} values={{ amount: <Money amount={order.total} /> }} />
        </span>
      ) : (
        <>
          <span className="customer-order__payment-detail customer-order__payment-detail--strong">
            <Template text={t('customerOrder.advanceCardNow')} values={{ amount: <Money amount={advanceNow} /> }} />
          </span>
          {advancePercent < 100 && advanceLater > 0 && (
            <span className="customer-order__payment-detail">
              <Template text={t('customerOrder.advanceCardLater')} values={{ amount: <Money amount={advanceLater} /> }} />
            </span>
          )}
        </>
      )}
    </span>
  )

  // Newest first; events stored in the same instant keep their real order (the later one first).
  const timeline = order.events
    .map((event, index) => ({ event, index, time: new Date(event.created_at).getTime() }))
    .sort((first, second) => second.time - first.time || second.index - first.index)
    .map(({ event }) => event)
  const eventLabel = (event: OrderEvent) => {
    if (event.status !== 'confirmed') return t(`status.customer.${event.status}` as TranslationKey)
    if (event.actor !== 'seller') return t('customerOrder.eventPlaced')
    return t(isAdvanceOrder ? 'customerOrder.eventAcceptedAdvance' : 'customerOrder.eventAccepted', { shop: order.shop.name })
  }
  // The header's Updates panel: the same wording as the timeline, plus the courier for a dispatch.
  const updateLine = (event: OrderEvent) => {
    if (event.status !== 'dispatched' || (!event.courier && !event.tracking_number)) return eventLabel(event)
    const eventCourier = findCourier(event.courier)
    const courierName = eventCourier ? t(eventCourier.label) : event.courier
    if (courierName && event.tracking_number) {
      return t('customerOrder.updates.dispatchedTracking', { courier: courierName, tracking: event.tracking_number })
    }
    return courierName
      ? t('customerOrder.updates.dispatchedWith', { courier: courierName })
      : t('customerOrder.updates.dispatchedNumber', { tracking: event.tracking_number ?? '' })
  }
  const updateItems: FeedItem[] = timeline.map((event, index) => ({
    id: String(event.id ?? `${event.status}-${event.created_at}-${index}`),
    at: event.created_at,
    content: updateLine(event),
    // Never news to the customer: what they did themselves, and the link being created (they opened it).
    unread: event.actor !== 'customer' && event.status !== 'waiting'
      && new Date(event.created_at).getTime() > (updatesSeen ?? 0),
  }))
  const unreadUpdates = updateItems.filter((item) => item.unread).length
  const courier = findCourier(timeline.find((event) => event.tracking_number)?.courier ?? null)
  const trackingEvent = timeline.find((event) => event.tracking_number)
  const cityLabel = (value: string) => {
    const option = CITY_OPTIONS.find(([, cityName]) => cityName.toLocaleLowerCase() === value.toLocaleLowerCase())
    return option ? t(`customerOrder.cities.${option[0]}` as TranslationKey) : value
  }
  const orderAddress = [
    order.customer_name ? { key: 'name', value: order.customer_name } : null,
    order.customer_phone ? { key: 'phone', value: order.customer_phone } : null,
    order.city ? { key: 'city', value: order.city } : null,
    order.area ? { key: 'area', value: order.area } : null,
    order.address ? { key: 'address', value: order.address } : null,
    order.landmark ? { key: 'landmark', value: order.landmark } : null,
  ].filter((part): part is { key: string; value: string } => part !== null)
  const pageMessage = error
    ? error instanceof ApiError ? t(`errors.${error.code}`) : t('errors.unknown')
    : null
  const hasBeenConfirmed = ['confirmed', 'dispatched', 'delivered', 'refused', 'unreachable'].includes(order.status)
    || order.events.some((event) => event.status === 'confirmed')

  return (
    <div className="customer-order" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
      <header className="customer-order__header">
        <div className="customer-order__header-inner">
          <div className="customer-order__shop">
            {order.shop.logo && <img className="customer-order__logo" src={order.shop.logo} alt="" />}
            <span className="customer-order__shop-name" style={{ color: shopTextColour(order.shop.color) }}>{order.shop.name}</span>
          </div>
          <div className="customer-order__header-tools">
            {activeStatus !== 'waiting' && (
              <FeedPopover
                badge={unreadUpdates > 0 ? <span aria-hidden="true" className="feed-dot" /> : null}
                buttonClassName="customer-updates"
                buttonContent={<span>{t('customerOrder.updates.button')}</span>}
                buttonLabel={unreadUpdates > 0
                  ? t('customerOrder.updates.buttonUnread', { count: unreadUpdates })
                  : t('customerOrder.updates.button')}
                emptyText={t('customerOrder.updates.empty')}
                items={updateItems}
                onMarkAllRead={markUpdatesRead}
                title={t('customerOrder.updates.title')}
              />
            )}
            {!isEmbedded() && <LanguageToggle />}
          </div>
        </div>
      </header>

      <main className="customer-order__main">
        {pageMessage && <div className="customer-order__refresh-error"><ErrorState message={pageMessage} onRetry={() => void reload()} /></div>}
        <div className="customer-order__intro">
          <h1>{introTitle}</h1>
          <p>{introDetail}</p>
          {lastUpdated && <p className="customer-order__updated">{t('customerOrder.updated', { time: relativeTime(lastUpdated, new Date(), lang) })}</p>}
        </div>

        {activeStatus === 'expired' && (
          <div className="customer-order__expired">
            <h2>{t('customerOrder.orderExpiredTitle')}</h2>
            <p>{t('customerOrder.orderExpiredDescription')}</p>
          </div>
        )}

        <div className="customer-order__layout">
          <div className="customer-order__primary">
            <OrderReceipt
              order={order}
              stamp={stampText}
              stampTone={stampTone}
              animateStamp={animateStamp}
              onCopyAccount={(value) => void handleCopy(value, t('customerOrder.paymentCopied'))}
            />

            {isWaiting && (
              <form className="customer-order__form" noValidate onSubmit={(event) => void confirmOrder(event)}>
                <h2>{t('customerOrder.addressTitle')}</h2>
                {prefilled.length > 0 && (
                  <div className="customer-order__memory" role="status">
                    <p>{t('customerOrder.savedDetailsFilled')}</p>
                    <button className="customer-order__memory-clear" onClick={clearSavedDetails} type="button">
                      {t('customerOrder.savedDetailsClear')}
                    </button>
                  </div>
                )}
                <Field
                  id="customer-name"
                  label={t('customerOrder.fullName')}
                  error={fieldErrorMessage('name')}
                  inputProps={{
                    autoComplete: 'name',
                    maxLength: 100,
                    onBlur: () => markTouched('name'),
                    onChange: (event) => setName(event.currentTarget.value),
                    required: true,
                    value: name,
                  }}
                />
                <Field
                  id="customer-phone"
                  label={t('customerOrder.mobile')}
                  hint={t('customerOrder.phoneHint')}
                  dir="ltr"
                  error={fieldErrorMessage('phone')}
                  inputProps={{
                    autoComplete: 'tel-national',
                    inputMode: 'tel',
                    onBlur: () => markTouched('phone'),
                    onChange: (event) => setPhone(formatPkPhone(event.currentTarget.value)),
                    placeholder: t('customerOrder.phonePlaceholder'),
                    required: true,
                    value: phone,
                  }}
                />
                <Field
                  id="customer-city"
                  as="select"
                  label={t('customerOrder.city')}
                  error={fieldErrorMessage('city')}
                  inputProps={{
                    onBlur: () => markTouched('city'),
                    onChange: (event) => setCity(event.currentTarget.value),
                    required: true,
                    value: city,
                  }}
                >
                  <option value="">{t('customerOrder.selectCity')}</option>
                  {CITY_OPTIONS.map(([key, value]) => (
                    <option key={value} value={value}>{t(`customerOrder.cities.${key}` as TranslationKey)}</option>
                  ))}
                  <option value="__other__">{t('customerOrder.cities.other')}</option>
                </Field>
                {city === '__other__' && (
                  <Field
                    id="customer-other-city"
                    label={t('customerOrder.otherCity')}
                    error={fieldError('city') && !cityValid ? t('customerOrder.otherCityRequired') : undefined}
                    inputProps={{
                      autoComplete: 'address-level2',
                      maxLength: 80,
                      onBlur: () => markTouched('city'),
                      onChange: (event) => setOtherCity(event.currentTarget.value),
                      required: true,
                      value: otherCity,
                    }}
                  />
                )}
                <Field
                  id="customer-area"
                  label={t('customerOrder.area')}
                  error={fieldErrorMessage('area')}
                  inputProps={{
                    autoComplete: 'address-level3',
                    maxLength: 120,
                    onBlur: () => markTouched('area'),
                    onChange: (event) => setArea(event.currentTarget.value),
                    required: true,
                    value: area,
                  }}
                />
                <Field
                  id="customer-address"
                  as="textarea"
                  label={t('customerOrder.address')}
                  error={fieldErrorMessage('address')}
                  inputProps={{
                    autoComplete: 'street-address',
                    maxLength: 500,
                    onBlur: () => markTouched('address'),
                    onChange: (event) => setAddress(event.currentTarget.value),
                    placeholder: t('customerOrder.addressPlaceholder'),
                    required: true,
                    rows: 3,
                    value: address,
                  }}
                />
                <Field
                  id="customer-landmark"
                  label={t('customerOrder.landmark')}
                  inputProps={{
                    maxLength: 120,
                    onChange: (event) => setLandmark(event.currentTarget.value),
                    placeholder: t('customerOrder.landmarkPlaceholder'),
                    value: landmark,
                  }}
                />
                <Field
                  as="textarea"
                  id="customer-note"
                  label={t('customerOrder.deliveryNote')}
                  hint={t('customerOrder.deliveryNoteCount', { count: deliveryNote.length, max: DELIVERY_NOTE_MAX })}
                  dir="auto"
                  inputProps={{
                    maxLength: DELIVERY_NOTE_MAX,
                    onChange: (event) => setDeliveryNote(event.currentTarget.value),
                    placeholder: t('customerOrder.deliveryNotePlaceholder'),
                    rows: 2,
                    value: deliveryNote,
                  }}
                />

                <div className="customer-order__location">
                  {location ? (
                    <div className="customer-order__location-added" role="status">
                      <span>{t('customerOrder.locationAdded')}</span>
                      <Button type="button" variant="ghost" onClick={() => setLocation(null)}>{t('customerOrder.removeLocation')}</Button>
                    </div>
                  ) : (
                    <Button type="button" variant="secondary" loading={gettingLocation} onClick={requestLocation}>
                      {gettingLocation ? t('customerOrder.locationLoading') : t('customerOrder.shareLocation')}
                    </Button>
                  )}
                  {geoError && <p className="customer-order__inline-note" role="status">{t(`customerOrder.location${geoError[0]?.toUpperCase()}${geoError.slice(1)}` as TranslationKey)}</p>}
                </div>

                <fieldset className="customer-order__payment">
                  <legend>{t('customerOrder.paymentTitle')}</legend>
                  {methods.length === 1 ? (
                    <div className="customer-order__payment-choice customer-order__payment-choice--static">
                      {methodCopy(methods[0])}
                    </div>
                  ) : (
                    <div className="customer-order__payment-options">
                      {methods.map((method) => (
                        <label className="customer-order__payment-choice" key={method}>
                          <input
                            type="radio"
                            name="payment-method"
                            value={method}
                            checked={selectedMethod === method}
                            disabled={processingScreenshot}
                            onChange={() => {
                              setPaymentMethod(method)
                              if (method === 'cod') removeScreenshot()
                            }}
                          />
                          {methodCopy(method)}
                        </label>
                      ))}
                    </div>
                  )}
                  {!selectedMethod && attempted && <p className="field__error">{t('customerOrder.paymentRequired')}</p>}
                </fieldset>

                {selectedMethod === 'advance' && (
                  <div className="customer-order__advance">
                    <p>
                      <Template text={t('customerOrder.advanceDescription')} values={{ amount: <Money amount={advanceNow} /> }} />
                    </p>
                    <PaymentAccountCards
                      accounts={paymentAccounts}
                      onCopy={(value) => void handleCopy(value, t('customerOrder.paymentCopied'))}
                    />
                    <p className="customer-order__advance-note">{t('customerOrder.advanceConfirmNote', { shop: order.shop.name })}</p>
                    <Field
                      id="payment-screenshot"
                      label={t('customerOrder.screenshot')}
                      error={screenshotMissing && !processingScreenshot && !screenshotError
                        && (attempted || disabledReason === 'customerOrder.confirmReasonScreenshotMissing')
                        ? t('customerOrder.screenshotRequired', { shop: order.shop.name })
                        : undefined}
                      inputProps={{
                        accept: 'image/avif,image/bmp,image/gif,image/jpeg,image/png,image/webp',
                        onChange: (event) => void chooseScreenshot(event),
                        required: true,
                        type: 'file',
                      }}
                    />
                    {screenshotPreview && (
                      <div className="customer-order__screenshot">
                        <img src={screenshotPreview} alt={t('customerOrder.screenshotAlt')} />
                        <Button type="button" variant="ghost" onClick={removeScreenshot}>{t('customerOrder.removeScreenshot')}</Button>
                      </div>
                    )}
                    {screenshotError && (
                      <p className="field__error" role="alert">
                        {t(screenshotError === 'images'
                          ? 'customerOrder.screenshotImagesOnly'
                          : screenshotError === 'large'
                            ? 'customerOrder.screenshotTooLarge'
                            : 'customerOrder.screenshotFailed')}
                      </p>
                    )}
                    {methods.includes('cod') && (
                      <button
                        className="link-button customer-order__cod-instead"
                        disabled={processingScreenshot}
                        onClick={() => {
                          setPaymentMethod('cod')
                          removeScreenshot()
                        }}
                        type="button"
                      >
                        {t('customerOrder.chooseCodInstead')}
                      </button>
                    )}
                  </div>
                )}

                <div className="customer-order__consent">
                  <label>
                    <input
                      type="checkbox"
                      checked={consented}
                      aria-invalid={Boolean(fieldErrorMessage('consent'))}
                      onBlur={() => markTouched('consent')}
                      onChange={(event) => setConsented(event.currentTarget.checked)}
                    />
                    <span>{t('customerOrder.consent', { shop: order.shop.name })}</span>
                  </label>
                  {fieldErrorMessage('consent') && <p className="field__error">{fieldErrorMessage('consent')}</p>}
                </div>

                {confirmError && (
                  <p className="customer-order__form-error" role="alert">
                    {confirmError === 'validation_failed'
                      ? t('customerOrder.fixForm')
                      : t(`errors.${confirmError}`)}
                  </p>
                )}
                <p className="customer-order__disabled-reason" aria-live="polite">
                  {!shouldShowConfirmButton && disabledReason ? t(disabledReason) : '\u00a0'}
                </p>
                <Button type="submit" className="customer-order__confirm" loading={confirming} disabled={!shouldShowConfirmButton}>
                  {t('customerOrder.confirm')}
                </Button>
              </form>
            )}

            {(isWaiting || activeStatus === 'confirmed') && (
              <section className="customer-order__cancel">
                {!cancelOpen ? (
                  <Button type="button" variant="ghost" onClick={() => setCancelOpen(true)}>{t('customerOrder.cancelOrder')}</Button>
                ) : (
                  <div className="customer-order__cancel-panel">
                    <p>{t('customerOrder.cancelPrompt')}</p>
                    <Field
                      id="cancel-reason"
                      label={t('customerOrder.cancelReason')}
                      inputProps={{
                        maxLength: 300,
                        onChange: (event) => setCancelReason(event.currentTarget.value),
                        placeholder: t('customerOrder.cancelReasonPlaceholder'),
                        value: cancelReason,
                      }}
                    />
                    {cancelError && <p className="field__error" role="alert">{t(`errors.${cancelError}`)}</p>}
                    <div className="customer-order__cancel-actions">
                      <Button type="button" variant="secondary" disabled={cancelling} onClick={() => setCancelOpen(false)}>
                        {t('customerOrder.keepOrder')}
                      </Button>
                      <Button type="button" variant="danger" loading={cancelling} onClick={() => void cancelOrder()}>
                        {t('customerOrder.confirmCancel')}
                      </Button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {activeStatus === 'confirmed' && (
              <section className="customer-order__whatsapp">
                <Button type="button" className="customer-order__whatsapp-button" onClick={sendConfirmationOnWhatsApp}>
                  {t('customerOrder.tellShop', { shop: order.shop.name })}
                </Button>
                <p>{t('customerOrder.confirmedWithoutWhatsApp', { shop: order.shop.name })}</p>
              </section>
            )}

            {isSupported() && !notifyOn && !notifyBlocked
              && ['confirmed', 'dispatched', 'refused', 'unreachable'].includes(order.status) && (
              <section className="customer-order__notify">
                <Button loading={enablingNotify} onClick={() => void turnOnNotifications()} type="button" variant="ghost">
                  {t('customerOrder.notifyMe', { shop: order.shop.name })}
                </Button>
              </section>
            )}

            {hasBeenConfirmed && (
              <section className="customer-order__receipt-actions" aria-label={t('customerOrder.receiptActions')}>
                <Button type="button" variant="secondary" onClick={() => window.print()}>{t('customerOrder.printReceipt')}</Button>
                <Button type="button" variant="secondary" onClick={() => void shareOrder()}>{t('customerOrder.shareOrder')}</Button>
              </section>
            )}
          </div>

          <aside className="customer-order__secondary">
            {activeStatus !== 'waiting' && (orderAddress.length > 0 || order.customer_note) && (
              <section className="customer-order__address-summary">
                <h2>{t('customerOrder.addressSummary')}</h2>
                <address>
                  {orderAddress.map((part) => (
                    <span key={part.key} className={part.key === 'phone' ? 'customer-order__phone' : ''}>
                      {part.key === 'phone'
                        ? <Ltr>{formatPkPhone(part.value)}</Ltr>
                        : part.key === 'city'
                          ? cityLabel(part.value)
                          : part.value}
                    </span>
                  ))}
                </address>
                {order.customer_note && (
                  <p className="customer-order__note">
                    <strong>{t('customerOrder.deliveryNoteLabel')}</strong>
                    <span dir="auto">{order.customer_note}</span>
                  </p>
                )}
              </section>
            )}

            {activeStatus === 'dispatched' && trackingEvent?.tracking_number && (
              <section className="customer-order__tracking">
                <h2>{t('customerOrder.tracking')}</h2>
                {trackingEvent.courier && (
                  <p>{t('customerOrder.courier')}: {courier ? t(courier.label) : <Ltr>{trackingEvent.courier}</Ltr>}</p>
                )}
                <div className="customer-order__tracking-code">
                  <span>{t('customerOrder.trackingNumber')}</span>
                  <Ltr>{trackingEvent.tracking_number}</Ltr>
                  <Button type="button" variant="secondary" onClick={() => void handleCopy(trackingEvent.tracking_number ?? '')}>
                    {t('common.copy')}
                  </Button>
                </div>
                {courier?.website && (
                  <a href={courier.website} target="_blank" rel="noopener noreferrer">
                    {t('customerOrder.trackOnWebsite', { courier: t(courier.label) })}
                  </a>
                )}
              </section>
            )}

            <section className="customer-order__timeline">
              <h2>{t('customerOrder.timelineTitle')}</h2>
              {timeline.length === 0 ? (
                <p>{t('customerOrder.timelineEmpty')}</p>
              ) : (
                <ol>
                  {timeline.map((event, index) => (
                    <li className={index === 0 ? 'customer-order__event customer-order__event--latest' : 'customer-order__event'} key={event.id ?? `${event.status}-${event.created_at}`}>
                      <div className="customer-order__event-heading">
                        <strong>{eventLabel(event)}</strong>
                        <time dateTime={event.created_at} title={formatDateTime(event.created_at, lang)}>
                          {relativeTime(event.created_at, new Date(), lang)}
                        </time>
                      </div>
                      {event.note && <p>{event.note}</p>}
                      <time className="customer-order__event-exact" dateTime={event.created_at}>
                        {formatDateTime(event.created_at, lang)}
                      </time>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </div>
      </main>
      <MadeWithFooter />
    </div>
  )
}

export function CustomerOrder() {
  const { orderId } = useParams()
  const t = useT()
  usePageTitle(orderId ? null : t('pageTitles.customerLoading', { app: BRAND_NAME }), { noindex: true })
  if (!orderId) {
    return <AppShell className="customer-order-page" footer={<MadeWithFooter />}><ErrorState message={t('errors.order_not_found')} /></AppShell>
  }
  return <CustomerOrderContent key={orderId} orderId={orderId} />
}

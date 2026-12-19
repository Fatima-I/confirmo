import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { Button } from '../components/ui/Button.tsx'
import { Divider } from '../components/ui/Divider.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { Field } from '../components/ui/Field.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { LoadingState } from '../components/ui/LoadingState.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'
import { useToast } from '../components/ui/useToast.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { useLang, useT } from '../i18n/hooks.ts'
import type { Lang, TranslationKey } from '../i18n/types.ts'
import { ApiError, createShop, sellerCreateOrder, sellerGetShop } from '../lib/api.ts'
import type { ApiErrorCode, PaymentDetails, Shop } from '../lib/types.ts'
import { clearSellerSecret, getSellerSecret, setSellerSecret } from '../lib/sellerSession.ts'
import { isValidPkPhone, normalizePkPhone, toWhatsAppNumber } from '../lib/phone.ts'
import { buildWaLink } from '../lib/whatsapp.ts'
import { parseOrderLine, type OrderFlagReason, type ParsedOrder } from '../lib/parseOrder.ts'

type Screen = 'loading' | 'setup' | 'builder' | 'load-error'
type MessageLanguage = 'en' | 'ur' | 'roman'

interface CreatedOrder {
  orderId: string
  code: string
  total: number
  customerPhone: string | null
}

const EXAMPLE_ORDER = '2 kurti M 1750, dupatta 900, delivery 250'
const EXPIRY_HOURS = [24, 48, 72, 168] as const

const SHOP_COLOURS = [
  { value: '#17624A', label: 'newOrder.shopColourGreen' },
  { value: '#E8A317', label: 'newOrder.shopColourSaffron' },
  { value: '#B3261E', label: 'newOrder.shopColourRed' },
  { value: '#1F1D18', label: 'newOrder.shopColourInk' },
  { value: '#8C5A43', label: 'newOrder.shopColourClay' },
  { value: '#60765A', label: 'newOrder.shopColourSage' },
] as const satisfies readonly { value: string; label: TranslationKey }[]

const FLAG_LABELS: Record<OrderFlagReason, TranslationKey> = {
  no_price: 'newOrder.noPriceFlag',
  no_name: 'newOrder.noNameFlag',
  unclear: 'newOrder.unclearFlag',
  duplicate_fee: 'newOrder.duplicateFeeFlag',
  fee_no_amount: 'newOrder.feeNoAmountFlag',
  too_many_items: 'newOrder.tooManyItemsFlag',
}

function apiErrorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown'
}

function defaultExpiry(hours: number): number {
  return EXPIRY_HOURS.reduce((closest, candidate) =>
    Math.abs(candidate - hours) < Math.abs(closest - hours) ? candidate : closest,
  )
}

function isSellerLinkSaved(secret: string): boolean {
  try {
    return window.localStorage.getItem(`confirmo.seller-link-saved:${secret}`) === 'true'
  } catch {
    return false
  }
}

function formatMessageTotal(amount: number, rupeesLabel: string): string {
  return `${rupeesLabel} ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(amount)}`
}

function optionalPaymentValue(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }

    const temporaryInput = document.createElement('textarea')
    temporaryInput.value = value
    temporaryInput.setAttribute('readonly', '')
    temporaryInput.style.position = 'fixed'
    temporaryInput.style.opacity = '0'
    document.body.append(temporaryInput)
    temporaryInput.select()
    const copied = document.execCommand('copy')
    temporaryInput.remove()
    return copied
  } catch {
    return false
  }
}

export function NewOrder() {
  const t = useT()
  const { lang } = useLang()
  const showToast = useToast()
  const [screen, setScreen] = useState<Screen>('loading')
  const [shop, setShop] = useState<Shop | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<ApiErrorCode | null>(null)
  const [setupError, setSetupError] = useState<ApiErrorCode | null>(null)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupAttempted, setSetupAttempted] = useState(false)
  const [shopName, setShopName] = useState('')
  const [shopPhone, setShopPhone] = useState('')
  const [shopColour, setShopColour] = useState<string>(SHOP_COLOURS[0].value)
  const [shopLanguage, setShopLanguage] = useState<Lang>(lang)
  const [payment, setPayment] = useState<PaymentDetails>({})
  const [sellerSecretStorageFailed, setSellerSecretStorageFailed] = useState(false)
  const [orderLine, setOrderLine] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerPhoneInvalid, setCustomerPhoneInvalid] = useState(false)
  const [expiryHours, setExpiryHours] = useState<number>(48)
  const [customerLanguage, setCustomerLanguage] = useState<Lang>(lang)
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<ApiErrorCode | null>(null)
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null)
  const [messageLanguage, setMessageLanguage] = useState<MessageLanguage>('roman')
  const [sellerLinkSaved, setSellerLinkSaved] = useState(false)
  const [sellerLinkStorageFailed, setSellerLinkStorageFailed] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)

  const loadShop = useCallback(async () => {
    setLoadError(null)
    const storedSecret = getSellerSecret()
    if (!storedSecret) {
      setSecret(null)
      setShop(null)
      setScreen('setup')
      return
    }

    setScreen('loading')
    setSecret(storedSecret)
    try {
      const currentShop = await sellerGetShop({ secret: storedSecret })
      setShop(currentShop)
      setExpiryHours(defaultExpiry(currentShop.default_expiry_hours))
      setCustomerLanguage(currentShop.language)
      setMessageLanguage(currentShop.language === 'en' ? 'roman' : 'ur')
      setScreen('builder')
    } catch (error) {
      const code = apiErrorCode(error)
      if (code === 'invalid_secret') {
        clearSellerSecret()
        setSecret(null)
        setShop(null)
        setScreen('setup')
        return
      }
      setLoadError(code)
      setScreen('load-error')
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadShop()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadShop])

  const parsedOrder: ParsedOrder = useMemo(() => parseOrderLine(orderLine), [orderLine])

  const handleShopSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSetupAttempted(true)
    setSetupError(null)
    const trimmedName = shopName.trim()
    if (!trimmedName || trimmedName.length > 60 || !isValidPkPhone(shopPhone)) return
    const normalizedPhone = normalizePkPhone(shopPhone)
    if (!normalizedPhone) return

    const whatsapp = toWhatsAppNumber(normalizedPhone)
    if (!whatsapp) return

    setSetupLoading(true)
    try {
      const result = await createShop({
        name: trimmedName,
        color: shopColour,
        logo: null,
        whatsapp,
        payment: {
          jazzcash: optionalPaymentValue(payment.jazzcash),
          easypaisa: optionalPaymentValue(payment.easypaisa),
          bank_name: optionalPaymentValue(payment.bank_name),
          bank_account: optionalPaymentValue(payment.bank_account),
          account_title: optionalPaymentValue(payment.account_title),
        },
        language: shopLanguage,
        expiry_hours: 48,
      })
      const stored = setSellerSecret(result.secret)
      setSellerSecretStorageFailed(!stored)
      setSecret(result.secret)
      setShop(result.shop)
      setExpiryHours(defaultExpiry(result.shop.default_expiry_hours))
      setCustomerLanguage(result.shop.language)
      setMessageLanguage(result.shop.language === 'en' ? 'roman' : 'ur')
      setScreen('builder')
    } catch (error) {
      setSetupError(apiErrorCode(error))
    } finally {
      setSetupLoading(false)
    }
  }

  const handleCreateOrder = async () => {
    if (!shop || !secret || !parsedOrder.items.length || parsedOrder.flagged.length) return
    const hasCustomerPhone = Boolean(customerPhone.trim())
    if (hasCustomerPhone && !isValidPkPhone(customerPhone)) {
      setCustomerPhoneInvalid(true)
      return
    }
    const normalizedPhone = hasCustomerPhone ? normalizePkPhone(customerPhone) : null
    setCustomerPhoneInvalid(false)
    setCreateError(null)
    setCreateLoading(true)
    try {
      const result = await sellerCreateOrder({
        secret,
        items: parsedOrder.items.map(({ name, option, quantity, unitPrice }) => ({
          name,
          option,
          quantity,
          unit_price: unitPrice,
        })),
        delivery_fee: parsedOrder.deliveryFee,
        discount: parsedOrder.discount,
        expiry_hours: expiryHours,
        customer_phone: normalizedPhone,
        lang: customerLanguage,
      })
      setCreatedOrder({
        orderId: result.order_id,
        code: result.code,
        total: parsedOrder.total,
        customerPhone: normalizedPhone,
      })
      setSellerLinkSaved(isSellerLinkSaved(secret))
      setSellerLinkStorageFailed(false)
      setMessageLanguage(shop.language === 'en' ? 'roman' : 'ur')
      setCopyFailed(false)
    } catch (error) {
      setCreateError(apiErrorCode(error))
    } finally {
      setCreateLoading(false)
    }
  }

  const handleCopy = async (value: string, successMessage: string) => {
    const copied = await copyText(value)
    setCopyFailed(!copied)
    if (copied) showToast(successMessage)
  }

  const handleSellerLinkSaved = (saved: boolean) => {
    if (!secret) return
    try {
      if (saved) window.localStorage.setItem(`confirmo.seller-link-saved:${secret}`, 'true')
      else window.localStorage.removeItem(`confirmo.seller-link-saved:${secret}`)
      setSellerLinkSaved(saved)
      setSellerLinkStorageFailed(false)
      if (saved) showToast(t('newOrder.savedSellerLinkToast'))
    } catch {
      setSellerLinkStorageFailed(true)
    }
  }

  if (screen === 'loading') {
    return <AppShell><div className="new-order-state"><LoadingState /></div></AppShell>
  }

  if (screen === 'load-error') {
    return (
      <AppShell>
        <div className="new-order-state">
          <ErrorState message={t(`errors.${loadError ?? 'unknown'}`)} onRetry={() => void loadShop()} />
        </div>
      </AppShell>
    )
  }

  if (screen === 'setup') {
    return (
      <AppShell className="new-order">
        <section className="shop-setup">
          <p className="eyebrow">{t('newOrder.title')}</p>
          <h1>{t('newOrder.setupTitle')}</h1>
          <p className="shop-setup__intro">{t('newOrder.setupIntro')}</p>
          <Paper className="shop-setup__paper">
            <form className="shop-setup__form" onSubmit={(event) => void handleShopSetup(event)} noValidate>
              <Field
                id="shop-name"
                label={t('newOrder.shopName')}
                hint={t('newOrder.shopNameHint')}
                error={setupAttempted && !shopName.trim() ? t('newOrder.shopNameRequired') : undefined}
                inputProps={{
                  autoComplete: 'organization',
                  maxLength: 60,
                  onChange: (event) => setShopName(event.target.value),
                  required: true,
                  value: shopName,
                }}
              />
              <Field
                id="shop-whatsapp"
                label={t('newOrder.whatsappNumber')}
                hint={t('newOrder.whatsappHint')}
                error={setupAttempted && !isValidPkPhone(shopPhone) ? t('newOrder.invalidPhone') : undefined}
                dir="ltr"
                inputProps={{
                  autoComplete: 'tel',
                  inputMode: 'tel',
                  onChange: (event) => setShopPhone(event.target.value),
                  placeholder: t('newOrder.phonePlaceholder'),
                  required: true,
                  value: shopPhone,
                }}
              />

              <fieldset className="shop-setup__colour-field">
                <legend>{t('newOrder.brandColour')}</legend>
                <div className="shop-setup__swatches" role="group" aria-label={t('newOrder.brandColour')}>
                  {SHOP_COLOURS.map((colour) => (
                    <button
                      aria-label={t(colour.label)}
                      aria-pressed={shopColour === colour.value}
                      className="shop-setup__swatch"
                      key={colour.value}
                      onClick={() => setShopColour(colour.value)}
                      style={{ '--swatch-colour': colour.value } as CSSProperties}
                      title={t(colour.label)}
                      type="button"
                    >
                      <span aria-hidden="true" />
                      <span>{t(colour.label)}</span>
                    </button>
                  ))}
                </div>
              </fieldset>

              <Field
                as="select"
                id="shop-language"
                label={t('newOrder.languageCustomers')}
                inputProps={{
                  onChange: (event) => setShopLanguage(event.target.value as Lang),
                  value: shopLanguage,
                }}
              >
                <option value="en">{t('newOrder.englishOption')}</option>
                <option value="ur">{t('newOrder.urduOption')}</option>
              </Field>

              <details className="shop-setup__payment">
                <summary>{t('newOrder.paymentDetails')}</summary>
                <div className="shop-setup__payment-fields">
                  <Field
                    id="payment-jazzcash"
                    label={t('newOrder.jazzCash')}
                    dir="ltr"
                    inputProps={{ autoComplete: 'tel', inputMode: 'tel', onChange: (event) => setPayment({ ...payment, jazzcash: event.target.value }), value: payment.jazzcash ?? '' }}
                  />
                  <Field
                    id="payment-easypaisa"
                    label={t('newOrder.easypaisa')}
                    dir="ltr"
                    inputProps={{ autoComplete: 'tel', inputMode: 'tel', onChange: (event) => setPayment({ ...payment, easypaisa: event.target.value }), value: payment.easypaisa ?? '' }}
                  />
                  <Field
                    id="payment-bank"
                    label={t('newOrder.bankName')}
                    inputProps={{ autoComplete: 'organization', onChange: (event) => setPayment({ ...payment, bank_name: event.target.value }), value: payment.bank_name ?? '' }}
                  />
                  <Field
                    id="payment-account"
                    label={t('newOrder.bankAccount')}
                    dir="ltr"
                    inputProps={{ autoComplete: 'off', onChange: (event) => setPayment({ ...payment, bank_account: event.target.value }), value: payment.bank_account ?? '' }}
                  />
                  <Field
                    id="payment-title"
                    label={t('newOrder.accountTitle')}
                    inputProps={{ autoComplete: 'name', onChange: (event) => setPayment({ ...payment, account_title: event.target.value }), value: payment.account_title ?? '' }}
                  />
                </div>
              </details>

              {setupError && <p className="new-order__error" role="alert">{t(`errors.${setupError}`)}</p>}
              <Button className="shop-setup__submit" loading={setupLoading} type="submit">
                {t('newOrder.startWithoutAccount')}
              </Button>
            </form>
          </Paper>
        </section>
      </AppShell>
    )
  }

  if (!shop || !secret) return null

  const orderLink = createdOrder
    ? `${window.location.origin}/o/${encodeURIComponent(createdOrder.orderId)}`
    : ''
  const sellerLink = `${window.location.origin}/s/${encodeURIComponent(secret)}`
  const messageKey: TranslationKey = messageLanguage === 'en'
    ? 'newOrder.messageTemplateEnglish'
    : messageLanguage === 'ur'
      ? 'newOrder.messageTemplateUrdu'
      : 'newOrder.messageTemplateRoman'
  const customerMessage = createdOrder
    ? t(messageKey, {
      shop: shop.name,
      code: createdOrder.code,
      total: formatMessageTotal(createdOrder.total, t('common.rupees')),
      link: orderLink,
    }).replaceAll('{customer?}', '')
    : ''
  const customerWaLink = createdOrder ? buildWaLink(createdOrder.customerPhone, customerMessage) : null
  const sellerWaLink = buildWaLink(shop.whatsapp, sellerLink)
  const createDisabled = !parsedOrder.items.length || parsedOrder.flagged.length > 0

  const builderContent = createdOrder ? (
    <section className="order-success" aria-labelledby="order-success-title">
      <div className="order-success__heading">
        <Stamp animate text={t('newOrder.linkReadyStamp')} tone="green" />
        <h1 id="order-success-title">{t('newOrder.linkReadyTitle')}</h1>
      </div>

      <Paper className="order-success__paper">
        <div className="order-success__code">
          <span className="order-success__label">{t('newOrder.orderCode')}</span>
          <Ltr className="order-success__code-value">{createdOrder.code}</Ltr>
        </div>
        <Divider />
        <label className="order-success__label" htmlFor="customer-order-link">{t('newOrder.customerLink')}</label>
        <div className="copy-row">
          <input id="customer-order-link" className="field__control copy-row__input" dir="ltr" readOnly value={orderLink} />
          <Button variant="secondary" onClick={() => void handleCopy(orderLink, t('common.copied'))}>{t('common.copy')}</Button>
        </div>

        <div className="order-success__message">
          <h2>{t('newOrder.messageForCustomer')}</h2>
          <Field
            as="select"
            id="customer-message-language"
            label={t('newOrder.messageLanguage')}
            inputProps={{
              onChange: (event) => setMessageLanguage(event.target.value as MessageLanguage),
              value: messageLanguage,
            }}
          >
            <option value="en">{t('newOrder.messageEnglish')}</option>
            <option value="ur">{t('newOrder.messageUrdu')}</option>
            <option value="roman">{t('newOrder.messageRoman')}</option>
          </Field>
          <textarea
            aria-label={t('newOrder.messageForCustomer')}
            className="field__control order-success__message-preview"
            dir={messageLanguage === 'ur' ? 'rtl' : 'ltr'}
            readOnly
            value={customerMessage}
          />
          <div className="order-success__actions">
            {customerWaLink && (
              <a className="button button--primary" href={customerWaLink} rel="noreferrer" target="_blank">
                {t('newOrder.sendWhatsApp')}
              </a>
            )}
            <Button variant="secondary" onClick={() => void handleCopy(customerMessage, t('newOrder.messageCopied'))}>
              {t('newOrder.copyMessage')}
            </Button>
          </div>
        </div>
        {copyFailed && <p className="new-order__error" role="status">{t('newOrder.copyFailed')}</p>}
      </Paper>

      {!sellerLinkSaved && (
        <Paper className="seller-link-card">
          <div className="seller-link-card__copy">
            <p className="eyebrow">{t('newOrder.sellerLink')}</p>
            <h2>{t('newOrder.saveSellerLinkTitle')}</h2>
            <p>{t('newOrder.saveSellerLinkDescription')}</p>
            <div className="copy-row">
              <input aria-label={t('newOrder.sellerLink')} className="field__control copy-row__input" dir="ltr" readOnly value={sellerLink} />
              <Button variant="secondary" onClick={() => void handleCopy(sellerLink, t('common.copied'))}>{t('common.copy')}</Button>
            </div>
            <div className="seller-link-card__actions">
              {sellerWaLink && (
                <a className="button button--secondary" href={sellerWaLink} rel="noreferrer" target="_blank">
                  {t('newOrder.sendToMyWhatsApp')}
                </a>
              )}
              <label className="seller-link-card__saved">
                <input
                  checked={sellerLinkSaved}
                  onChange={(event) => handleSellerLinkSaved(event.target.checked)}
                  type="checkbox"
                />
                <span>{t('newOrder.savedSellerLink')}</span>
              </label>
            </div>
            {sellerLinkStorageFailed && <p className="new-order__error" role="alert">{t('newOrder.sellerLinkStorageError')}</p>}
          </div>
          <div className="seller-link-card__qr" aria-label={t('newOrder.sellerLink')} role="img">
            <QRCodeSVG bgColor="#F4EDDC" fgColor="#1F1D18" includeMargin level="M" size={160} value={sellerLink} />
          </div>
        </Paper>
      )}
      {sellerSecretStorageFailed && <p className="new-order__warning" role="status">{t('newOrder.storageWarning')}</p>}
      <div className="order-success__footer">
        <Button variant="secondary" onClick={() => {
          setCreatedOrder(null)
          setOrderLine('')
          setCustomerPhone('')
          setCustomerPhoneInvalid(false)
          setCreateError(null)
          setExpiryHours(defaultExpiry(shop.default_expiry_hours))
          setCustomerLanguage(shop.language)
        }}>
          {t('newOrder.createAnother')}
        </Button>
        <Link className="button button--primary" to={`/s/${encodeURIComponent(secret)}`}>{t('newOrder.viewOrders')}</Link>
      </div>
    </section>
  ) : (
    <section className="order-builder" aria-labelledby="order-builder-title">
      <div className="order-builder__heading">
        <p className="eyebrow">{t('newOrder.title')}</p>
        <h1 id="order-builder-title">{t('newOrder.builderTitle')}</h1>
      </div>

      {sellerSecretStorageFailed && <p className="new-order__warning" role="status">{t('newOrder.storageWarning')}</p>}

      <div className="order-builder__grid">
        <div className="order-builder__form-column">
          <Field
            as="textarea"
            id="order-line"
            label={t('newOrder.typeOrder')}
            dir="auto"
            inputProps={{
              autoFocus: true,
              onChange: (event) => {
                setOrderLine(event.target.value)
                setCreateError(null)
              },
              placeholder: t('newOrder.orderExample'),
              rows: 4,
              value: orderLine,
            }}
          />
          <Button className="order-builder__example" variant="ghost" onClick={() => setOrderLine(EXAMPLE_ORDER)}>
            {t('newOrder.tryExample')}
          </Button>

          <details className="order-builder__options" open>
            <summary>{t('newOrder.moreOptions')}</summary>
            <div className="order-builder__option-fields">
              <Field
                id="customer-phone"
                label={t('newOrder.customerPhone')}
                hint={t('newOrder.customerPhoneHint')}
                error={customerPhoneInvalid ? t('newOrder.invalidPhone') : undefined}
                dir="ltr"
                inputProps={{
                  autoComplete: 'tel',
                  inputMode: 'tel',
                  onChange: (event) => {
                    setCustomerPhone(event.target.value)
                    setCustomerPhoneInvalid(false)
                  },
                  placeholder: t('newOrder.phonePlaceholder'),
                  value: customerPhone,
                }}
              />
              <Field
                as="select"
                id="order-expiry"
                label={t('newOrder.expiresAfter')}
                inputProps={{ onChange: (event) => setExpiryHours(Number(event.target.value)), value: expiryHours }}
              >
                {EXPIRY_HOURS.map((hours) => (
                  <option key={hours} value={hours}>
                    {t(`newOrder.expiry${hours}` as TranslationKey)}
                  </option>
                ))}
              </Field>
              <Field
                as="select"
                id="customer-language"
                label={t('newOrder.customerPageLanguage')}
                inputProps={{
                  onChange: (event) => setCustomerLanguage(event.target.value as Lang),
                  value: customerLanguage,
                }}
              >
                <option value="en">{t('newOrder.englishOption')}</option>
                <option value="ur">{t('newOrder.urduOption')}</option>
              </Field>
            </div>
          </details>
          {createError && (
            <div className="order-builder__create-error" role="alert">
              <p>{t(`errors.${createError}`)}</p>
              <Button variant="secondary" onClick={() => void handleCreateOrder()}>{t('common.retry')}</Button>
            </div>
          )}
          {createDisabled && (
            <p className="order-builder__disabled-hint">
              {parsedOrder.flagged.length ? t('newOrder.createNeedsFixes') : t('newOrder.createNeedsItem')}
            </p>
          )}
          <Button className="order-builder__submit" disabled={createDisabled} loading={createLoading} onClick={() => void handleCreateOrder()}>
            {t('newOrder.createLink')}
          </Button>
        </div>

        <div className="order-builder__preview-column">
          <h2 className="order-builder__preview-title">{t('newOrder.receiptPreview')}</h2>
          {parsedOrder.flagged.length > 0 && (
            <div className="order-builder__flags">
              {parsedOrder.flagged.map((flag, index) => (
                <div className="order-builder__flag" key={`${flag.raw}-${index}`}>
                  <span className="order-builder__flag-heading">{t('newOrder.fixFlag')}</span>
                  <Ltr className="order-builder__flag-raw">{flag.raw}</Ltr>
                  <p>{t(FLAG_LABELS[flag.reason])}</p>
                </div>
              ))}
            </div>
          )}

          <Paper className="order-receipt" receipt>
            {parsedOrder.items.length > 0 ? (
              <>
                <div className="order-receipt__items">
                  {parsedOrder.items.map((item, index) => (
                    <div className="order-receipt__item" key={`${item.raw}-${index}`}>
                      <div className="order-receipt__item-name" dir="auto">
                        <strong>
                          {item.option
                            ? t('newOrder.itemLineWithOption', { quantity: item.quantity, name: item.name, option: item.option })
                            : t('newOrder.itemLine', { quantity: item.quantity, name: item.name })}
                        </strong>
                        <small><Money amount={item.unitPrice} /> {t('newOrder.each')}</small>
                      </div>
                      <Money amount={item.quantity * item.unitPrice} className="order-receipt__line-total" />
                    </div>
                  ))}
                </div>
                <Divider />
                <dl className="order-receipt__totals">
                  <div><dt>{t('newOrder.subtotal')}</dt><dd><Money amount={parsedOrder.subtotal} /></dd></div>
                  <div><dt>{t('newOrder.delivery')}</dt><dd><Money amount={parsedOrder.deliveryFee} /></dd></div>
                  {parsedOrder.discount > 0 && <div><dt>{t('newOrder.discount')}</dt><dd><Money amount={parsedOrder.discount} /></dd></div>}
                  <div className="order-receipt__grand-total"><dt>{t('common.total')}</dt><dd><Money amount={parsedOrder.total} /></dd></div>
                </dl>
              </>
            ) : (
              <div className="order-receipt__empty">
                <p>{t('newOrder.emptyPreviewFirst')}</p>
                <p>{t('newOrder.emptyPreviewSecond')}</p>
              </div>
            )}
          </Paper>
        </div>
      </div>
    </section>
  )

  return (
    <div className="app-shell">
      <header className="seller-header">
        <div className="seller-header__inner">
          <span className="seller-header__shop" style={{ color: shop.color }}>{shop.name}</span>
          <div className="seller-header__actions">
            <Link to={`/s/${encodeURIComponent(secret)}`}>{t('newOrder.myOrders')}</Link>
            <LanguageToggle />
          </div>
        </div>
      </header>
      <main className="page-container new-order">{builderContent}</main>
      <footer className="site-footer">
        <span className="site-footer__rule" aria-hidden="true" />
      </footer>
    </div>
  )
}

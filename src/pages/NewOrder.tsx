import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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
import { Template } from '../components/ui/Template.tsx'
import { useToast } from '../components/ui/useToast.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { SellerLinkCard } from '../components/seller/SellerLinkCard.tsx'
import { MessageEditor } from '../components/seller/MessageEditor.tsx'
import { PaymentMethodsEditor } from '../components/PaymentMethodsEditor.tsx'
import { useLang, useT } from '../i18n/hooks.ts'
import type { Lang, TranslationKey } from '../i18n/types.ts'
import { ApiError, createShop, sellerCreateOrder, sellerGetShop, sellerListOrders } from '../lib/api.ts'
import type { ApiErrorCode, Shop } from '../lib/types.ts'
import { copyText } from '../lib/clipboard.ts'
import { clearSellerSecret, getSellerSecret, isSellerLinkSaved, setSellerSecret } from '../lib/sellerSession.ts'
import { isValidPkPhone, normalizePkPhone, toWhatsAppNumber } from '../lib/phone.ts'
import { buildWaLink } from '../lib/whatsapp.ts'
import { parseOrderLine, type OrderFlagReason, type ParsedOrder } from '../lib/parseOrder.ts'
import { advanceAmount, balanceAmount, isValidAdvancePercent, MAX_ADVANCE_PERCENT, MIN_ADVANCE_PERCENT } from '../lib/payment.ts'
import { accountsFromDrafts, draftsAreValid, type PaymentAccountDraft } from '../lib/paymentMethods.ts'
import { appendSegment, buildRecentItems, type RecentItem } from '../lib/recentItems.ts'
import { defaultMessageLanguage, type MessageLanguage } from '../lib/sellerMessages.ts'

type Screen = 'loading' | 'setup' | 'builder' | 'load-error'
type SetupPayMethod = 'cod' | 'advance'
type AdvancePreset = (typeof ADVANCE_PRESETS)[number] | 'custom'

interface CreatedOrder {
  orderId: string
  code: string
  total: number
  customerPhone: string | null
}

const EXAMPLE_ORDER = '2 kurti M 1750, dupatta 900, delivery 250'
const EXPIRY_HOURS = [24, 48, 72, 168] as const
const ADVANCE_PRESETS = [25, 50, 75, 100] as const
const ADVANCE_EXAMPLE_TOTAL = 3000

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

function formatMessageTotal(amount: number, rupeesLabel: string): string {
  return `${rupeesLabel} ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(amount)}`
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
  const [paymentDrafts, setPaymentDrafts] = useState<PaymentAccountDraft[]>([])
  const [payCod, setPayCod] = useState(true)
  const [payAdvance, setPayAdvance] = useState(false)
  const [payKeepOneHint, setPayKeepOneHint] = useState(false)
  const [advancePreset, setAdvancePreset] = useState<AdvancePreset>(50)
  const [customPercent, setCustomPercent] = useState('')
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
  const [messageDraft, setMessageDraft] = useState<string | null>(null)
  const [recentItems, setRecentItems] = useState<RecentItem[]>([])
  const recentLoadedFor = useRef<string | null>(null)
  const orderLineRef = useRef<HTMLTextAreaElement>(null)
  const [sellerLinkSaved, setSellerLinkSaved] = useState(false)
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
      setMessageLanguage(defaultMessageLanguage(currentShop.language))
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

  useEffect(() => {
    if (screen !== 'builder' || !secret || recentLoadedFor.current === secret) return
    recentLoadedFor.current = secret
    let active = true
    sellerListOrders({ secret })
      .then((orders) => {
        if (active) setRecentItems(buildRecentItems(orders))
      })
      .catch(() => {
        // Recent items are a shortcut only; the builder works the same without them.
        if (active) setRecentItems([])
      })
    return () => {
      active = false
    }
  }, [screen, secret])

  const parsedOrder: ParsedOrder = useMemo(() => parseOrderLine(orderLine), [orderLine])

  const advancePercent = advancePreset === 'custom'
    ? (/^\d{1,3}$/.test(customPercent.trim()) ? Number(customPercent.trim()) : Number.NaN)
    : advancePreset
  const advancePercentValid = isValidAdvancePercent(advancePercent)
  const paymentAccountsValid = draftsAreValid(paymentDrafts)

  const togglePayMethod = (method: SetupPayMethod) => {
    const isOn = method === 'cod' ? payCod : payAdvance
    const otherOn = method === 'cod' ? payAdvance : payCod
    if (isOn && !otherOn) {
      setPayKeepOneHint(true)
      return
    }
    setPayKeepOneHint(false)
    if (method === 'cod') setPayCod(!isOn)
    else setPayAdvance(!isOn)
  }

  const focusFirstSetupError = () => {
    window.setTimeout(() => {
      const invalid = document.querySelector<HTMLElement>('.shop-setup__form [aria-invalid="true"]')
      if (invalid) invalid.focus()
      else document.querySelector('.shop-setup__form .field__error')?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  const handleShopSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSetupAttempted(true)
    setSetupError(null)
    const trimmedName = shopName.trim()
    if (!trimmedName || trimmedName.length > 60 || !isValidPkPhone(shopPhone)) {
      focusFirstSetupError()
      return
    }
    if (!payCod && !payAdvance) return
    if (payAdvance && (!advancePercentValid || !paymentAccountsValid)) {
      focusFirstSetupError()
      return
    }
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
        payment: { methods: payAdvance ? accountsFromDrafts(paymentDrafts) : [] },
        language: shopLanguage,
        expiry_hours: 48,
        pay_cod: payCod,
        pay_advance: payAdvance,
        advance_percent: payAdvance ? advancePercent : MAX_ADVANCE_PERCENT,
      })
      const stored = setSellerSecret(result.secret)
      setSellerSecretStorageFailed(!stored)
      setSecret(result.secret)
      setShop(result.shop)
      setExpiryHours(defaultExpiry(result.shop.default_expiry_hours))
      setCustomerLanguage(result.shop.language)
      setMessageLanguage(defaultMessageLanguage(result.shop.language))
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
      setMessageLanguage(defaultMessageLanguage(customerLanguage))
      setMessageDraft(null)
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
      <AppShell className="new-order new-order--setup">
        <section className="shop-setup">
          <p className="eyebrow">{t('newOrder.title')}</p>
          <h1>{t('newOrder.setupTitle')}</h1>
          <p className="shop-setup__intro">{t('newOrder.setupIntro')}</p>
          <Paper className="shop-setup__paper">
            <form className="shop-setup__form" onSubmit={(event) => void handleShopSetup(event)} noValidate>
              <div className="shop-setup__columns">
                <div className="shop-setup__column">
                  <h2 className="shop-setup__column-title">{t('newOrder.shopSectionTitle')}</h2>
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
                </div>

                <div className="shop-setup__column shop-setup__column--payment">
                  <fieldset className="pay-setup">
                    <legend className="pay-setup__title">{t('newOrder.paymentSectionTitle')}</legend>
                    <div className="pay-setup__cards">
                      {([
                        ['cod', payCod, 'newOrder.payCodTitle', 'newOrder.payCodDescription'],
                        ['advance', payAdvance, 'newOrder.payAdvanceTitle', 'newOrder.payAdvanceDescription'],
                      ] as const).map(([method, isOn, titleKey, descriptionKey]) => (
                        <button
                          aria-describedby={payKeepOneHint ? 'pay-keep-one' : undefined}
                          aria-pressed={isOn}
                          className="pay-setup__card"
                          key={method}
                          onClick={() => togglePayMethod(method)}
                          type="button"
                        >
                          <span className="pay-setup__card-copy">
                            <span className="pay-setup__card-title">{t(titleKey)}</span>
                            <span className="pay-setup__card-description">{t(descriptionKey)}</span>
                          </span>
                          <span className="switch" aria-hidden="true"><span /></span>
                        </button>
                      ))}
                    </div>
                    {payKeepOneHint && <p className="pay-setup__hint" id="pay-keep-one" role="status">{t('newOrder.payKeepOne')}</p>}

                    {payAdvance && (
                      <div className="pay-setup__advance">
                        <fieldset className="pay-setup__segments-field">
                          <legend>{t('newOrder.advanceAmountLabel')}</legend>
                          <div className="pay-setup__segments">
                            {[...ADVANCE_PRESETS, 'custom' as const].map((preset) => (
                              <label className="pay-setup__segment" key={preset}>
                                <input
                                  checked={advancePreset === preset}
                                  name="advance-percent"
                                  onChange={() => setAdvancePreset(preset)}
                                  type="radio"
                                  value={preset}
                                />
                                <span>
                                  {preset === 'custom'
                                    ? t('newOrder.customPercent')
                                    : <Ltr>{t('newOrder.advancePercentOption', { percent: preset })}</Ltr>}
                                  {preset === MAX_ADVANCE_PERCENT && <small>{t('newOrder.fullAdvance')}</small>}
                                </span>
                              </label>
                            ))}
                          </div>
                        </fieldset>
                        {advancePreset === 'custom' && (
                          <Field
                            id="advance-custom-percent"
                            label={t('newOrder.customPercentLabel')}
                            hint={t('newOrder.customPercentHint')}
                            error={(setupAttempted || customPercent.trim()) && !advancePercentValid ? t('newOrder.customPercentError') : undefined}
                            dir="ltr"
                            inputProps={{
                              inputMode: 'numeric',
                              max: MAX_ADVANCE_PERCENT,
                              min: MIN_ADVANCE_PERCENT,
                              onChange: (event) => setCustomPercent(event.target.value),
                              step: 1,
                              type: 'number',
                              value: customPercent,
                            }}
                          />
                        )}
                        {advancePercentValid && (
                          <p className="pay-setup__example" aria-live="polite">
                            <Template
                              text={t(advancePercent >= MAX_ADVANCE_PERCENT ? 'newOrder.advanceExampleFull' : 'newOrder.advanceExample')}
                              values={{
                                order: <Money amount={ADVANCE_EXAMPLE_TOTAL} />,
                                now: <Money amount={advanceAmount(ADVANCE_EXAMPLE_TOTAL, advancePercent)} />,
                                later: <Money amount={balanceAmount(ADVANCE_EXAMPLE_TOTAL, advancePercent)} />,
                              }}
                            />
                          </p>
                        )}
                      </div>
                    )}
                  </fieldset>

                  {payAdvance && (
                    <PaymentMethodsEditor
                      drafts={paymentDrafts}
                      idPrefix="setup-accounts"
                      onChange={setPaymentDrafts}
                      showErrors={setupAttempted}
                    />
                  )}
                </div>
              </div>

              <div className="shop-setup__footer">
                {setupError && <p className="new-order__error" role="alert">{t(`errors.${setupError}`)}</p>}
                <Button className="shop-setup__submit" loading={setupLoading} type="submit">
                  {t('newOrder.startWithoutAccount')}
                </Button>
              </div>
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
  const messageKey: TranslationKey = messageLanguage === 'en'
    ? 'newOrder.messageTemplateEnglish'
    : messageLanguage === 'ur'
      ? 'newOrder.messageTemplateUrdu'
      : 'newOrder.messageTemplateRoman'
  const messageTemplate = createdOrder
    ? t(messageKey, {
      shop: shop.name,
      code: createdOrder.code,
      total: formatMessageTotal(createdOrder.total, t('common.rupees')),
      link: orderLink,
    }).replaceAll('{customer?}', '')
    : ''
  const customerMessage = messageDraft ?? messageTemplate
  const customerWaLink = createdOrder && customerMessage.trim() ? buildWaLink(createdOrder.customerPhone, customerMessage) : null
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
          <MessageEditor
            draft={messageDraft}
            id="customer-message"
            label={t('newOrder.messageText')}
            language={messageLanguage}
            onDraftChange={setMessageDraft}
            onLanguageChange={(next) => {
              setMessageLanguage(next)
              setMessageDraft(null)
            }}
            template={messageTemplate}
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
        <SellerLinkCard
          onSavedChange={setSellerLinkSaved}
          saved={sellerLinkSaved}
          secret={secret}
          whatsapp={shop.whatsapp}
        />
      )}
      {sellerSecretStorageFailed && <p className="new-order__warning" role="status">{t('newOrder.storageWarning')}</p>}
      <div className="order-success__footer">
        <Button variant="secondary" onClick={() => {
          setCreatedOrder(null)
          setMessageDraft(null)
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
          {recentItems.length > 0 && (
            <div className="recent-items">
              <p className="recent-items__title" id="recent-items-title">{t('newOrder.recentItems')}</p>
              <ul className="recent-items__list" aria-labelledby="recent-items-title">
                {recentItems.map((item) => (
                  <li key={item.key}>
                    <button
                      className="recent-items__chip"
                      onClick={() => {
                        setOrderLine((current) => appendSegment(current, item.segment))
                        setCreateError(null)
                        window.requestAnimationFrame(() => {
                          const field = orderLineRef.current
                          if (!field) return
                          field.focus()
                          field.setSelectionRange(field.value.length, field.value.length)
                        })
                      }}
                      type="button"
                    >
                      <span className="visually-hidden">{t('newOrder.addRecentItem')} </span>
                      <span dir="auto">{item.name}</span>
                      {item.option && <span aria-hidden="true">·</span>}
                      {item.option && <span dir="auto">{item.option}</span>}
                      <span aria-hidden="true">·</span>
                      <Money amount={item.unitPrice} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Field
            as="textarea"
            id="order-line"
            label={t('newOrder.typeOrder')}
            dir="auto"
            inputProps={{
              ref: orderLineRef,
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

import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { MessageEditor } from '../../components/seller/MessageEditor.tsx'
import { SellerLinkCard } from '../../components/seller/SellerLinkCard.tsx'
import { Button } from '../../components/ui/Button.tsx'
import { Divider } from '../../components/ui/Divider.tsx'
import { Field } from '../../components/ui/Field.tsx'
import { Ltr } from '../../components/ui/Ltr.tsx'
import { Money } from '../../components/ui/Money.tsx'
import { Paper } from '../../components/ui/Paper.tsx'
import { Stamp } from '../../components/ui/Stamp.tsx'
import { useToast } from '../../components/ui/useToast.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import type { Lang, TranslationKey } from '../../i18n/types.ts'
import { ApiError, sellerCreateOrder } from '../../lib/api.ts'
import { copyText } from '../../lib/clipboard.ts'
import { isEmbedded, postOpenOrder } from '../../lib/embed.ts'
import { EXAMPLE_ORDER_LINE, parseOrderLine, type OrderFlagReason, type ParsedOrder } from '../../lib/parseOrder.ts'
import { formatPkPhone, isValidPkPhone, normalizePkPhone } from '../../lib/phone.ts'
import { appendSegment, buildRecentItems } from '../../lib/recentItems.ts'
import { defaultMessageLanguage, formatMessageAmount, type MessageLanguage } from '../../lib/sellerMessages.ts'
import { sellerPagePath } from '../../lib/sellerSession.ts'
import { EXPIRY_HOURS, expiryLabelKey, nearestExpiry } from '../../lib/shopOptions.ts'
import type { ApiErrorCode } from '../../lib/types.ts'
import { buildWaLink } from '../../lib/whatsapp.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'

interface CreatedOrder {
  orderId: string
  code: string
  total: number
  customerPhone: string | null
}

/** Navigation state the setup page passes after creating a shop. */
export interface NewOrderLocationState {
  storageFailed?: boolean
}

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

function isNewOrderState(value: unknown): value is NewOrderLocationState {
  return typeof value === 'object' && value !== null
}

/** /s/:secret/new: write an order in one line, then share the link with the customer. */
export function NewOrderPage() {
  const t = useT()
  const showToast = useToast()
  const location = useLocation()
  const { linkSaved, orders, reload, secret, setLinkSaved, shop, unseen } = useSeller()
  usePageTitle(t('pageTitles.builder', { shop: shop.name }), { count: unseen })
  const storageFailed = isNewOrderState(location.state) && location.state.storageFailed === true
  const [orderLine, setOrderLine] = useState('')
  // "New order for this customer" on the order panel arrives with ?phone=03XXXXXXXXX.
  const [searchParams, setSearchParams] = useSearchParams()
  const [customerPhone, setCustomerPhone] = useState(() => {
    const fromLink = searchParams.get('phone') ?? ''
    return isValidPkPhone(fromLink) ? formatPkPhone(fromLink) : ''
  })
  const [optionsOpen, setOptionsOpen] = useState(true)
  const [customerPhoneInvalid, setCustomerPhoneInvalid] = useState(false)
  const [expiryHours, setExpiryHours] = useState<number>(() => nearestExpiry(shop.default_expiry_hours))
  const [customerLanguage, setCustomerLanguage] = useState<Lang>(shop.language)
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<ApiErrorCode | null>(null)
  const [createdOrder, setCreatedOrder] = useState<CreatedOrder | null>(null)
  const [messageLanguage, setMessageLanguage] = useState<MessageLanguage>(() => defaultMessageLanguage(shop.language))
  const [messageDraft, setMessageDraft] = useState<string | null>(null)
  const [copyFailed, setCopyFailed] = useState(false)
  const orderLineRef = useRef<HTMLTextAreaElement>(null)

  // The number is now in the field; drop it from the address bar so a reload or a shared URL does not repeat it.
  useEffect(() => {
    if (!searchParams.has('phone')) return
    const next = new URLSearchParams(searchParams)
    next.delete('phone')
    setSearchParams(next, { replace: true, state: location.state })
  }, [location.state, searchParams, setSearchParams])

  const parsedOrder: ParsedOrder = useMemo(() => parseOrderLine(orderLine), [orderLine])
  const recentItems = useMemo(() => buildRecentItems(orders ?? []), [orders])

  const handleCreateOrder = async () => {
    if (!parsedOrder.items.length || parsedOrder.flagged.length) return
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
      setMessageLanguage(defaultMessageLanguage(customerLanguage))
      setMessageDraft(null)
      setCopyFailed(false)
      void reload()
      window.scrollTo({ top: 0 })
    } catch (error) {
      setCreateError(apiErrorCode(error))
    } finally {
      setCreateLoading(false)
    }
  }

  const handleCopy = async (value: string, successMessage: string) => {
    const copied = await copyText(value)
    setCopyFailed(!copied)
    if (copied) showToast(successMessage, 'success')
  }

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
      total: formatMessageAmount(createdOrder.total, t('common.rupees')),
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
            {isEmbedded() && (
              <Button onClick={() => postOpenOrder(createdOrder.orderId)}>{t('newOrder.openOnPhone')}</Button>
            )}
            {customerWaLink && (
              <a className={`button ${isEmbedded() ? 'button--secondary' : 'button--primary'}`} href={customerWaLink} rel="noreferrer" target="_blank">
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

      {!linkSaved && (
        <SellerLinkCard
          onSavedChange={setLinkSaved}
          saved={linkSaved}
          secret={secret}
          whatsapp={shop.whatsapp}
        />
      )}
      {storageFailed && <p className="new-order__warning" role="status">{t('newOrder.storageWarning')}</p>}
      <div className="order-success__footer">
        <Button variant="secondary" onClick={() => {
          setCreatedOrder(null)
          setMessageDraft(null)
          setOrderLine('')
          setCustomerPhone('')
          setCustomerPhoneInvalid(false)
          setCreateError(null)
          setExpiryHours(nearestExpiry(shop.default_expiry_hours))
          setCustomerLanguage(shop.language)
        }}>
          {t('newOrder.createAnother')}
        </Button>
        <Link className="button button--primary" to={sellerPagePath(secret)}>{t('newOrder.viewOrders')}</Link>
      </div>
    </section>
  ) : (
    <section className="order-builder" aria-labelledby="order-builder-title">
      <div className="seller-page__head">
        <div>
          <h1 className="seller-page__title" id="order-builder-title">{t('newOrder.builderTitle')}</h1>
          <p className="seller-page__subtitle">{t('newOrder.builderSubtitle')}</p>
        </div>
      </div>

      {storageFailed && <p className="new-order__warning" role="status">{t('newOrder.storageWarning')}</p>}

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
          <Button className="order-builder__example" variant="ghost" onClick={() => setOrderLine(EXAMPLE_ORDER_LINE)}>
            {t('newOrder.tryExample')}
          </Button>

          <details
            className="order-builder__options"
            onToggle={(event) => setOptionsOpen(event.currentTarget.open)}
            open={optionsOpen}
          >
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
                    {t(expiryLabelKey(hours))}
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


  return <div className="seller-page new-order">{builderContent}</div>
}

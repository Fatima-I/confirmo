import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Check, Copy, MapPin, MessageCircle, Phone } from 'lucide-react'
import { Button } from '../components/ui/Button.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { Field } from '../components/ui/Field.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'
import { useToast } from '../components/ui/useToast.ts'
import { useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import { ApiError, riderGetOrder, riderSetOutcome } from '../lib/api.ts'
import { copyText } from '../lib/clipboard.ts'
import { formatPkPhone, normalizePkPhone, toWhatsAppNumber } from '../lib/phone.ts'
import type { ApiErrorCode, RiderOrder } from '../lib/types.ts'

type Outcome = 'delivered' | 'unreachable' | 'refused'

const REFRESH_MS = 15_000
const OUTCOMES: readonly Outcome[] = ['delivered', 'unreachable', 'refused']

const OUTCOME_KEYS: Record<Outcome, { button: TranslationKey; prompt: TranslationKey; confirm: TranslationKey; doneTitle: TranslationKey; doneBody: TranslationKey }> = {
  delivered: {
    button: 'rider.delivered',
    prompt: 'rider.deliveredPrompt',
    confirm: 'rider.deliveredConfirm',
    doneTitle: 'rider.doneDeliveredTitle',
    doneBody: 'rider.doneDeliveredBody',
  },
  unreachable: {
    button: 'rider.unreachable',
    prompt: 'rider.unreachablePrompt',
    confirm: 'rider.unreachableConfirm',
    doneTitle: 'rider.doneUnreachableTitle',
    doneBody: 'rider.doneUnreachableBody',
  },
  refused: {
    button: 'rider.refused',
    prompt: 'rider.refusedPrompt',
    confirm: 'rider.refusedConfirm',
    doneTitle: 'rider.doneRefusedTitle',
    doneBody: 'rider.doneRefusedBody',
  },
}

/** Asks search engines not to list this page while it is open. */
function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex'
    document.head.append(meta)
    return () => meta.remove()
  }, [])
}

function errorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown'
}

function mapsLink(order: RiderOrder): string | null {
  if (order.lat !== null && order.lng !== null) {
    return `https://www.google.com/maps?q=${order.lat},${order.lng}`
  }
  const text = [order.address, order.landmark, order.area, order.city].filter(Boolean).join(', ')
  return text ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}` : null
}

function RiderHeader({ shopName }: { shopName: string | null }) {
  return (
    <header className="rider-header">
      <span className="rider-header__shop" dir="auto">{shopName ?? ''}</span>
      <LanguageToggle />
    </header>
  )
}

function RiderSkeleton() {
  const t = useT()
  return (
    <div className="rider-page">
      <RiderHeader shopName={null} />
      <main className="rider-main">
        <div className="rider-skeleton" role="status" aria-label={t('rider.loading')}>
          <span className="rider-skeleton__code" />
          <span className="rider-skeleton__collect" />
          <span className="rider-skeleton__line" />
          <span className="rider-skeleton__line rider-skeleton__line--short" />
          <span className="rider-skeleton__block" />
        </div>
      </main>
    </div>
  )
}

/** /r/:token: what a rider needs at the door. No login; the token in the link is the key. */
export function Rider() {
  const { token = '' } = useParams()
  const t = useT()
  const showToast = useToast()
  const [order, setOrder] = useState<RiderOrder | null>(null)
  const [error, setError] = useState<ApiErrorCode | null>(null)
  const [loading, setLoading] = useState(true)
  const [choice, setChoice] = useState<Outcome | null>(null)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [done, setDone] = useState<Outcome | null>(null)
  const [changed, setChanged] = useState(false)
  const requestId = useRef(0)

  useNoIndex()

  const load = useCallback(async () => {
    const current = ++requestId.current
    try {
      const result = await riderGetOrder({ token })
      if (current !== requestId.current) return
      setOrder(result)
      setError(null)
    } catch (reason) {
      if (current !== requestId.current) return
      setError(errorCode(reason))
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [token])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) return load()
    })
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  useEffect(() => {
    const original = document.title
    return () => {
      document.title = original
    }
  }, [])
  useEffect(() => {
    document.title = order ? t('rider.pageTitle', { code: order.code, shop: order.shop_name }) : t('rider.title')
  }, [order, t])

  const retry = () => {
    setLoading(true)
    setError(null)
    void load()
  }

  if (error === 'rider_link_invalid') {
    return (
      <div className="rider-page">
        <RiderHeader shopName={null} />
        <main className="rider-main">
          <Paper className="rider-invalid" receipt>
            <div className="rider-invalid__stamp"><Stamp text={t('rider.invalidStamp')} tone="red" /></div>
            <h1>{t('rider.invalidTitle')}</h1>
            <p>{t('rider.invalidBody')}</p>
          </Paper>
        </main>
      </div>
    )
  }

  if (!order && loading) return <RiderSkeleton />

  if (!order) {
    return (
      <div className="rider-page">
        <RiderHeader shopName={null} />
        <main className="rider-main rider-main--center">
          <ErrorState message={t(`errors.${error ?? 'unknown'}`)} onRetry={retry} />
        </main>
      </div>
    )
  }

  const phone = order.customer_phone ? normalizePkPhone(order.customer_phone) : null
  const waNumber = toWhatsAppNumber(order.customer_phone)
  const maps = mapsLink(order)
  // Right after "Delivered" or "Refused" the page shows the final card before the refresh confirms it.
  const closedByRider = done === 'delivered' || done === 'refused'
  const canUpdate = (order.status === 'dispatched' || order.status === 'unreachable') && !closedByRider
  const finalStatus = closedByRider || order.status === 'delivered' || order.status === 'cancelled'
    || order.status === 'refused' || order.status === 'expired'
  const notYet = order.status === 'confirmed' || order.status === 'waiting'
  const addressText = [order.address, order.landmark, order.area, order.city].filter(Boolean).join(', ')

  const submitOutcome = async () => {
    if (!choice) return
    setSaving(true)
    setSaveError(null)
    setChanged(false)
    try {
      await riderSetOutcome({ token, outcome: choice, note: note.trim() || null })
      setDone(choice)
      setChoice(null)
      setNote('')
      void load()
    } catch (reason) {
      const code = errorCode(reason)
      if (code === 'invalid_transition') {
        setChoice(null)
        setChanged(true)
        void load()
      } else if (code === 'rider_link_invalid') {
        setError(code)
      } else {
        setSaveError(t(`errors.${code}`))
      }
    } finally {
      setSaving(false)
    }
  }

  const copyAddress = async () => {
    const copied = await copyText(addressText)
    showToast(copied ? t('rider.addressCopied') : t('rider.copyFailed'), copied ? 'success' : 'error')
  }

  let finalCard = null
  if (done && (closedByRider || (done === 'unreachable' && order.status === 'unreachable'))) {
    const keys = OUTCOME_KEYS[done]
    finalCard = (
      <section className={`rider-final rider-final--${done}`} role="status">
        {done === 'delivered' && <Check aria-hidden="true" className="rider-final__icon" size={28} strokeWidth={1.75} />}
        <h2>{t(keys.doneTitle)}</h2>
        <p>{t(keys.doneBody, { shop: order.shop_name })}</p>
      </section>
    )
  } else if (finalStatus) {
    finalCard = (
      <section className={`rider-final rider-final--${order.status}`} role="status">
        <h2>{t(`rider.final.${order.status}` as TranslationKey)}</h2>
        <p>{t('rider.finalBody')}</p>
      </section>
    )
  }

  return (
    <div className="rider-page">
      <RiderHeader shopName={order.shop_name} />
      <main className="rider-main">
        <div className="rider-code">
          <span className="rider-code__label">{t('rider.order')}</span>
          <h1><Ltr className="rider-code__value">{order.code}</Ltr></h1>
          <span className={`rider-code__status rider-code__status--${order.status}`}>
            {t(`status.seller.${order.status}` as TranslationKey)}
          </span>
        </div>

        {changed && <p className="rider-notice" role="status">{t('rider.changed')}</p>}
        {finalCard}

        {notYet && (
          <section className="rider-final rider-final--waiting" role="status">
            <h2>{t('rider.notDispatchedTitle')}</h2>
            <p>{t('rider.notDispatchedBody', { shop: order.shop_name })}</p>
          </section>
        )}

        {!finalStatus && (
          <>
            {order.cod_amount > 0 ? (
              <section className="rider-collect" aria-labelledby="rider-collect-label">
                <span className="rider-collect__label" id="rider-collect-label">{t('rider.collect')}</span>
                <Money amount={order.cod_amount} className="rider-collect__amount" />
                <span className="rider-collect__hint">
                  {order.payment_method === 'advance' ? t('rider.collectBalance') : t('rider.collectCash')}
                </span>
              </section>
            ) : (
              <section className="rider-collect rider-collect--none">
                <span className="rider-collect__label">{t('rider.nothingToCollect')}</span>
                <span className="rider-collect__hint">{t('rider.nothingToCollectHint')}</span>
              </section>
            )}

            <section className="rider-card" aria-labelledby="rider-customer">
              <h2 className="rider-card__label" id="rider-customer">{t('rider.deliverTo')}</h2>
              <p className="rider-customer__name" dir="auto">{order.customer_name ?? t('rider.noName')}</p>
              {phone && <Ltr className="rider-customer__phone">{formatPkPhone(phone)}</Ltr>}
              {(phone || waNumber) && (
                <div className="rider-contact">
                  {phone && (
                    <a className="button button--primary rider-contact__call" href={`tel:${phone}`}>
                      <Phone aria-hidden="true" size={20} strokeWidth={1.75} />
                      {t('rider.call')}
                    </a>
                  )}
                  {waNumber && (
                    <a className="button button--secondary" href={`https://wa.me/${waNumber}`} rel="noopener noreferrer" target="_blank">
                      <MessageCircle aria-hidden="true" size={20} strokeWidth={1.75} />
                      {t('rider.whatsapp')}
                    </a>
                  )}
                </div>
              )}

              <address className="rider-address">
                {order.address && <span className="rider-address__main" dir="auto">{order.address}</span>}
                {order.area && <span dir="auto">{order.area}</span>}
                {order.city && <span dir="auto">{order.city}</span>}
                {order.landmark && (
                  <span className="rider-address__landmark" dir="auto">
                    {t('rider.landmark')}: {order.landmark}
                  </span>
                )}
                {!addressText && <span className="rider-address__missing">{t('rider.noAddress')}</span>}
              </address>
              {addressText && (
                <div className="rider-contact">
                  <Button variant="secondary" onClick={() => void copyAddress()}>
                    <Copy aria-hidden="true" size={18} strokeWidth={1.75} />
                    {t('rider.copyAddress')}
                  </Button>
                  {maps && (
                    <a className="button button--secondary" href={maps} rel="noopener noreferrer" target="_blank">
                      <MapPin aria-hidden="true" size={18} strokeWidth={1.75} />
                      {t(order.lat !== null && order.lng !== null ? 'rider.openPin' : 'rider.openMaps')}
                    </a>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        {canUpdate && (
          <section className="rider-card rider-outcomes" aria-labelledby="rider-outcome-title">
            <h2 className="rider-card__label" id="rider-outcome-title">{t('rider.outcomeTitle')}</h2>
            {order.status === 'unreachable' && !done && <p className="rider-outcomes__note">{t('rider.unreachableNote')}</p>}
            {choice ? (
              <div className={`rider-confirm rider-confirm--${choice}`}>
                <p className="rider-confirm__prompt">{t(OUTCOME_KEYS[choice].prompt)}</p>
                <Field
                  id="rider-note"
                  label={t('rider.note')}
                  dir="auto"
                  inputProps={{
                    maxLength: 300,
                    onChange: (event) => setNote(event.target.value),
                    placeholder: t('rider.notePlaceholder'),
                    value: note,
                  }}
                />
                {saveError && <p className="field__error" role="alert">{saveError}</p>}
                <div className="rider-confirm__actions">
                  <Button variant="secondary" disabled={saving} onClick={() => {
                    setChoice(null)
                    setSaveError(null)
                  }}>
                    {t('rider.back')}
                  </Button>
                  <Button
                    loading={saving}
                    onClick={() => void submitOutcome()}
                    variant={choice === 'delivered' ? 'primary' : 'danger'}
                  >
                    {t(OUTCOME_KEYS[choice].confirm)}
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rider-outcomes__buttons">
                {OUTCOMES.map((outcome) => (
                  <Button
                    className={`rider-outcome rider-outcome--${outcome}`}
                    key={outcome}
                    onClick={() => {
                      setChoice(outcome)
                      setSaveError(null)
                      setChanged(false)
                    }}
                    variant={outcome === 'delivered' ? 'primary' : 'secondary'}
                  >
                    {t(OUTCOME_KEYS[outcome].button)}
                  </Button>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}

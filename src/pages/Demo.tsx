import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, RotateCcw } from 'lucide-react'
import { BRAND_NAME } from '../config/brand.ts'
import { Button } from '../components/ui/Button.tsx'
import { ErrorState } from '../components/ui/ErrorState.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { LoadingState } from '../components/ui/LoadingState.tsx'
import { useLiveRefresh } from '../hooks/useLiveRefresh.ts'
import { useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import { getOrderPublic } from '../lib/api.ts'
import { DEMO_SHOP_NAME, resetDemo, startDemo, type DemoSession } from '../lib/demoSession.ts'
import { isOpenOrderMessage } from '../lib/embed.ts'

type Screen = 'customer' | 'seller'
type Phase =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; session: DemoSession }

const STEPS = [1, 2, 3, 4] as const
type Step = (typeof STEPS)[number]

interface StepGuideProps {
  orderId: string
  screen: Screen
  onShow: (screen: Screen) => void
  onReset: () => void
}

/** The numbered strip in the demo header. Follows the order shown on the phone, live. */
function StepGuide({ onReset, onShow, orderId, screen }: StepGuideProps) {
  const t = useT()
  const [signalKey, setSignalKey] = useState<string | null>(null)
  const load = useCallback(async () => {
    const order = await getOrderPublic({ order_id: orderId })
    setSignalKey(order.signal_key)
    return order
  }, [orderId])
  const { data: order, error } = useLiveRefresh(load, signalKey)

  if (!order && error) {
    return (
      <div className="demo-guide demo-guide--problem" role="status">
        <p className="demo-guide__line">{t('demo.orderChanged')}</p>
        <Button className="demo-guide__action" onClick={onReset}>{t('demo.reset')}</Button>
      </div>
    )
  }

  let step: Step | null = null
  if (order) {
    if (order.status === 'waiting') step = 1
    else if (order.status === 'confirmed') step = order.accepted ? 3 : 2
    else step = 4
  }

  let line = t('demo.guideLoading')
  let follow: string | null = null
  let action = null
  if (order && step === 1) {
    line = t('demo.step1')
    if (screen !== 'customer') {
      action = <Button className="demo-guide__action demo-only-narrow" variant="secondary" onClick={() => onShow('customer')}>{t('demo.goCustomer')}</Button>
    }
  } else if (order && step === 2) {
    line = t('demo.step2')
    if (screen !== 'seller') {
      action = <Button className="demo-guide__action demo-only-narrow" variant="secondary" onClick={() => onShow('seller')}>{t('demo.goSeller')}</Button>
    }
  } else if (order && step === 3) {
    line = t('demo.step3')
    follow = t('demo.step3Next')
    if (screen !== 'customer') {
      action = <Button className="demo-guide__action demo-only-narrow" variant="secondary" onClick={() => onShow('customer')}>{t('demo.goCustomer')}</Button>
    }
  } else if (order && step === 4) {
    line = t('demo.stepDone', { status: t(`status.seller.${order.status}` as TranslationKey) })
    action = <Button className="demo-guide__action demo-guide__again" onClick={onReset}>{t('demo.startAgain')}</Button>
  }

  return (
    <div className="demo-guide">
      <ol className="demo-guide__steps" aria-label={t('demo.stepsLabel')}>
        {STEPS.map((number) => {
          const state = step === null || number > step ? 'next' : number === step ? 'current' : 'done'
          return (
            <li aria-current={state === 'current' ? 'step' : undefined} className={`demo-guide__step is-${state}`} key={number}>
              <span aria-hidden="true">{number}</span>
              <span className="visually-hidden">{t(`demo.stepName${number}` as TranslationKey)}</span>
            </li>
          )
        })}
      </ol>
      <div className="demo-guide__text" aria-live="polite">
        <p className="demo-guide__line">{line}</p>
        {follow && <p className="demo-guide__follow">{follow}</p>}
      </div>
      {action}
    </div>
  )
}

function FrameLoading({ label }: { label: string }) {
  return (
    <div className="demo-frame__loading" role="status">
      <LoaderCircle aria-hidden="true" className="state-card__spinner" size={22} strokeWidth={1.75} />
      <span>{label}</span>
    </div>
  )
}

/** /demo: the seller board and the customer's phone side by side, on a fresh demo shop. */
export function Demo() {
  const t = useT()
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [resetCount, setResetCount] = useState(0)
  const [phoneOrderId, setPhoneOrderId] = useState<string | null>(null)
  const [screen, setScreen] = useState<Screen>('customer')
  const [loadedSeller, setLoadedSeller] = useState<string | null>(null)
  const [loadedPhone, setLoadedPhone] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    startDemo().then((session) => {
      if (!active) return
      setPhase({ kind: 'ready', session })
      setPhoneOrderId(session.orderId)
    }).catch(() => {
      if (active) setPhase({ kind: 'error' })
    })
    return () => {
      active = false
    }
  }, [attempt])

  // "Open it on the phone" in the seller frame: show that order on the phone frame and follow it.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (!isOpenOrderMessage(event.data)) return
      setPhoneOrderId(event.data.orderId)
      setScreen('customer')
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useEffect(() => {
    const original = document.title
    return () => {
      document.title = original
    }
  }, [])
  useEffect(() => {
    document.title = `${t('demo.pageTitle')} · ${BRAND_NAME}`
  }, [t])

  const reset = async () => {
    const old = phase.kind === 'ready' ? phase.session : null
    setPhase({ kind: 'loading' })
    try {
      const session = await resetDemo(old)
      setPhase({ kind: 'ready', session })
      setPhoneOrderId(session.orderId)
      setResetCount((count) => count + 1)
      setScreen('customer')
    } catch {
      setPhase({ kind: 'error' })
    }
  }

  const retry = () => {
    setPhase({ kind: 'loading' })
    setAttempt((count) => count + 1)
  }

  const session = phase.kind === 'ready' ? phase.session : null
  const sellerSrc = session ? `/s/${encodeURIComponent(session.secret)}?embed=1` : null
  const phoneSrc = session && phoneOrderId ? `/o/${encodeURIComponent(phoneOrderId)}?embed=1` : null
  const sellerFrameKey = `seller-${resetCount}`
  const phoneFrameKey = `phone-${resetCount}`
  const sellerReady = sellerSrc !== null && loadedSeller === `${sellerFrameKey}|${sellerSrc}`
  const phoneReady = phoneSrc !== null && loadedPhone === `${phoneFrameKey}|${phoneSrc}`

  return (
    <div className="demo">
      <header className="demo-header">
        <Link className="wordmark demo-header__wordmark" to="/">{BRAND_NAME}</Link>
        <div className="demo-header__guide">
          {session && phoneOrderId ? (
            <StepGuide
              key={`${resetCount}-${phoneOrderId}`}
              onReset={() => void reset()}
              onShow={setScreen}
              orderId={phoneOrderId}
              screen={screen}
            />
          ) : (
            <div className="demo-guide">
              <ol className="demo-guide__steps" aria-hidden="true">
                {STEPS.map((number) => <li className="demo-guide__step is-next" key={number}><span>{number}</span></li>)}
              </ol>
              <p className="demo-guide__line demo-guide__line--muted">{t('demo.settingUp', { shop: DEMO_SHOP_NAME })}</p>
            </div>
          )}
        </div>
        <div className="demo-header__tools">
          <Link className="demo-header__own" to="/new?new=1">{t('demo.makeOwn')}</Link>
          <Button
            className="demo-header__reset"
            disabled={phase.kind === 'loading'}
            onClick={() => void reset()}
            title={t('demo.reset')}
            variant="ghost"
          >
            <RotateCcw aria-hidden="true" size={18} strokeWidth={1.75} />
            <span className="demo-header__reset-label">{t('demo.reset')}</span>
          </Button>
          <LanguageToggle />
        </div>
      </header>

      <main className="demo-stage" data-screen={screen}>
        <h1 className="visually-hidden">{t('demo.heading', { app: BRAND_NAME })}</h1>
        {phase.kind === 'loading' && (
          <div className="demo-stage__state">
            <LoadingState message={t('demo.settingUp', { shop: DEMO_SHOP_NAME })} />
          </div>
        )}
        {phase.kind === 'error' && (
          <div className="demo-stage__state">
            <ErrorState message={t('demo.startFailed')} onRetry={retry} />
          </div>
        )}
        {session && sellerSrc && (
          <>
            <section aria-labelledby="demo-seller-tab" className="demo-pane demo-pane--seller">
              <h2 className="demo-pane__tab" id="demo-seller-tab">{t('demo.sellerTab', { shop: DEMO_SHOP_NAME })}</h2>
              <div className="demo-frame demo-frame--ledger">
                <iframe
                  allow="clipboard-write"
                  key={sellerFrameKey}
                  onLoad={() => setLoadedSeller(`${sellerFrameKey}|${sellerSrc}`)}
                  src={sellerSrc}
                  title={t('demo.sellerFrameTitle', { shop: DEMO_SHOP_NAME })}
                />
                {!sellerReady && <FrameLoading label={t('demo.openingSeller')} />}
              </div>
            </section>

            <section aria-labelledby="demo-phone-tab" className="demo-pane demo-pane--phone">
              <h2 className="demo-pane__tab" id="demo-phone-tab">{t('demo.phoneTab')}</h2>
              <div className="demo-phone">
                <div className="demo-frame demo-frame--phone">
                  {phoneSrc && (
                    <iframe
                      allow="clipboard-write; geolocation"
                      key={phoneFrameKey}
                      onLoad={() => setLoadedPhone(`${phoneFrameKey}|${phoneSrc}`)}
                      src={phoneSrc}
                      title={t('demo.phoneFrameTitle')}
                    />
                  )}
                  {!phoneReady && <FrameLoading label={t('demo.openingPhone')} />}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {session && (
        <div aria-label={t('demo.switchLabel')} className="demo-switch" role="group">
          <button aria-pressed={screen === 'customer'} onClick={() => setScreen('customer')} type="button">
            {t('demo.switchCustomer')}
          </button>
          <button aria-pressed={screen === 'seller'} onClick={() => setScreen('seller')} type="button">
            {t('demo.switchSeller')}
          </button>
        </div>
      )}
    </div>
  )
}

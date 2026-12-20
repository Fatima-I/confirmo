import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { BRAND_NAME } from '../config/brand.ts'
import { useT } from '../i18n/hooks.ts'
import type { TranslationKey } from '../i18n/types.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { Divider } from '../components/ui/Divider.tsx'
import { LanguageToggle } from '../components/ui/LanguageToggle.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'
import { EXAMPLE_ORDER_LINE, parseOrderLine } from '../lib/parseOrder.ts'
import { getSellerSecret, sellerPagePath } from '../lib/sellerSession.ts'

const HOW_STEPS: { title: TranslationKey; body: TranslationKey }[] = [
  { title: 'landing.step1Title', body: 'landing.step1Body' },
  { title: 'landing.step2Title', body: 'landing.step2Body' },
  { title: 'landing.step3Title', body: 'landing.step3Body' },
]

const FIXES: { title: TranslationKey; body: TranslationKey }[] = [
  { title: 'landing.fakeTitle', body: 'landing.fakeBody' },
  { title: 'landing.addressTitle', body: 'landing.addressBody' },
  { title: 'landing.whereTitle', body: 'landing.whereBody' },
  { title: 'landing.lostTitle', body: 'landing.lostBody' },
]

const COMPARE_ROWS: { topic: TranslationKey; others: TranslationKey; us: TranslationKey }[] = [
  { topic: 'landing.rowSetup', others: 'landing.setupOthers', us: 'landing.setupUs' },
  { topic: 'landing.rowCustomer', others: 'landing.customerOthers', us: 'landing.customerUs' },
  { topic: 'landing.rowCost', others: 'landing.costOthers', us: 'landing.costUs' },
]

function ExampleReceipt() {
  const t = useT()
  // The real parser, so the receipt always shows exactly what the order builder would compute.
  const parsed = useMemo(() => parseOrderLine(EXAMPLE_ORDER_LINE), [])

  return (
    <figure className="landing-receipt" aria-label={t('landing.receiptLabel')}>
      <Paper as="div" className="landing-receipt__paper" receipt>
        <p className="landing-receipt__label">{t('landing.receiptTyped')}</p>
        <p className="landing-receipt__typed" dir="ltr"><Ltr>{EXAMPLE_ORDER_LINE}</Ltr></p>
        <p className="landing-receipt__label landing-receipt__label--becomes">{t('landing.receiptBecomes')}</p>
        <Divider />
        <ul className="landing-receipt__items">
          {parsed.items.map((item, index) => (
            <li className="landing-receipt__item" key={`${item.raw}-${index}`}>
              <span dir="auto">
                {item.option
                  ? t('newOrder.itemLineWithOption', { quantity: item.quantity, name: item.name, option: item.option })
                  : t('newOrder.itemLine', { quantity: item.quantity, name: item.name })}
              </span>
              <Money amount={item.quantity * item.unitPrice} />
            </li>
          ))}
          {parsed.deliveryFee > 0 && (
            <li className="landing-receipt__item landing-receipt__item--fee">
              <span>{t('newOrder.delivery')}</span>
              <Money amount={parsed.deliveryFee} />
            </li>
          )}
          {parsed.discount > 0 && (
            <li className="landing-receipt__item landing-receipt__item--fee">
              <span>{t('newOrder.discount')}</span>
              <Money amount={-parsed.discount} />
            </li>
          )}
        </ul>
        <Divider />
        <p className="landing-receipt__total">
          <span>{t('common.total')}</span>
          <Money amount={parsed.total} />
        </p>
        <div className="landing-receipt__stamp">
          <Stamp animate text={t('customerOrder.stampConfirmed')} tone="red" />
        </div>
      </Paper>
    </figure>
  )
}

/** The front door: short, receipt-styled, and two clicks from the live demo. */
export function Landing() {
  const t = useT()
  const [sellerSecret] = useState(getSellerSecret)

  useEffect(() => {
    const original = document.title
    return () => {
      document.title = original
    }
  }, [])
  useEffect(() => {
    document.title = t('landing.pageTitle', { app: BRAND_NAME })
  }, [t])

  const footer = (
    <div className="landing-footer">
      <div className="landing-footer__row">
        <span className="site-footer__brand">{BRAND_NAME}</span>
        <span className="landing-footer__made">{t('landing.madeIn')}</span>
        <LanguageToggle />
      </div>
      <p className="landing-footer__privacy">{t('landing.privacy')}</p>
    </div>
  )

  return (
    <AppShell className="landing" footer={footer}>
      <section className="landing-hero" aria-labelledby="landing-title">
        <div className="landing-hero__copy">
          <p className="eyebrow"><span className="eyebrow__dot" aria-hidden="true" />{t('landing.eyebrow')}</p>
          <h1 id="landing-title">{t('landing.tagline')}</h1>
          <p className="landing-hero__lead">{t('landing.lead')}</p>
          <div className="landing-hero__actions">
            <Link className="button button--primary" to="/demo">
              {t('landing.tryDemo')}
              <ArrowUpRight aria-hidden="true" className="landing__arrow" size={18} strokeWidth={1.75} />
            </Link>
            <Link className="button button--secondary" to="/new">{t('landing.createOrder')}</Link>
          </div>
          {sellerSecret && (
            <Link className="link-button landing-hero__shop" to={sellerPagePath(sellerSecret)}>{t('landing.openShop')}</Link>
          )}
        </div>
        <ExampleReceipt />
      </section>

      <section className="landing-section" aria-labelledby="landing-how">
        <h2 id="landing-how">{t('landing.howTitle')}</h2>
        <ol className="landing-how">
          {HOW_STEPS.map((step, index) => (
            <li className="landing-how__step" key={step.title}>
              <span aria-hidden="true" className="landing-how__number">{String(index + 1).padStart(2, '0')}</span>
              <h3>{t(step.title)}</h3>
              <p>{t(step.body)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="landing-section" aria-labelledby="landing-fixes">
        <h2 id="landing-fixes">{t('landing.fixesTitle')}</h2>
        <ul className="landing-fixes">
          {FIXES.map((fix) => (
            <li className="landing-fixes__item" key={fix.title}>
              <h3 dir="auto">{t(fix.title)}</h3>
              <p>{t(fix.body)}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="landing-section" aria-labelledby="landing-compare">
        <h2 id="landing-compare">{t('landing.compareTitle')}</h2>
        <p className="landing-section__intro">{t('landing.compareIntro')}</p>
        <Paper className="landing-compare">
          <table>
            <caption className="visually-hidden">{t('landing.compareCaption', { app: BRAND_NAME })}</caption>
            <thead>
              <tr>
                <th scope="col"><span className="visually-hidden">{t('landing.compareTopic')}</span></th>
                <th scope="col">{t('landing.compareOthers')}</th>
                <th className="landing-compare__us" scope="col">{t('landing.compareUs', { app: BRAND_NAME })}</th>
              </tr>
            </thead>
            <tbody>
              {COMPARE_ROWS.map((row) => (
                <tr key={row.topic}>
                  <th scope="row">{t(row.topic)}</th>
                  <td>{t(row.others)}</td>
                  <td className="landing-compare__us">{t(row.us)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Paper>
      </section>

      <section className="landing-final" aria-labelledby="landing-final">
        <h2 id="landing-final">{t('landing.finalTitle')}</h2>
        <p>{t('landing.finalBody')}</p>
        <Link className="button button--secondary" to="/demo">
          {t('landing.tryDemo')}
          <ArrowUpRight aria-hidden="true" className="landing__arrow" size={18} strokeWidth={1.75} />
        </Link>
      </section>
    </AppShell>
  )
}

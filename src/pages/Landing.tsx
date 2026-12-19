import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { BRAND_NAME } from '../config/brand.ts'
import { useLang, useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Divider } from '../components/ui/Divider.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Money } from '../components/ui/Money.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'

export function Landing() {
  const t = useT()
  const { lang } = useLang()
  const navigate = useNavigate()

  return (
    <AppShell className="landing">
      <section className="landing__hero">
        <div className="landing__copy">
          <p className="eyebrow"><span className="eyebrow__dot" />{t('landing.eyebrow')}</p>
          <h1>{lang === 'ur' ? t('landing.tagline') : t('landing.title')}</h1>
          <p className="landing__tagline" dir="auto">{lang === 'ur' ? t('landing.title') : t('landing.tagline')}</p>
          <p className="landing__description">{t('landing.description')}</p>
          <div className="landing__actions">
            <Button onClick={() => navigate('/demo')}>
              {t('landing.tryDemo')} <ArrowUpRight aria-hidden="true" size={18} />
            </Button>
            <Button variant="secondary" onClick={() => navigate('/new')}>
              {t('landing.createOrder')} <ArrowDownLeft aria-hidden="true" size={18} />
            </Button>
          </div>
          <p className="landing__footnote">{t('landing.footnote')}</p>
        </div>

        <div className="landing__receipt-wrap" aria-label={t('landing.receiptLabel')}>
          <Paper className="receipt-preview" receipt>
            <div className="receipt-preview__topline">
              <span>{t('landing.receiptLabel')}</span>
              <Ltr>#{BRAND_NAME.slice(0, 1)}482</Ltr>
            </div>
            <div className="receipt-preview__stamp">
              <Stamp text={t('landing.stamp')} tone="green" animate />
            </div>
            <div className="receipt-preview__product">
              <div className="receipt-preview__product-mark" aria-hidden="true">02</div>
              <div>
                <p className="receipt-preview__item">{t('landing.receiptItem')}</p>
                <p className="receipt-preview__detail">{t('landing.receiptDelivery')}</p>
              </div>
              <Check className="receipt-preview__check" aria-hidden="true" size={20} />
            </div>
            <Divider />
            <div className="receipt-preview__total">
              <span>{t('common.total')}</span>
              <Money amount={2650} />
            </div>
            <div className="receipt-preview__ticket">
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
              <span aria-hidden="true" />
            </div>
          </Paper>
          <span className="landing__side-note" aria-hidden="true">01 / 04</span>
        </div>
      </section>
    </AppShell>
  )
}

import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'
import { usePageTitle } from '../hooks/usePageTitle.ts'
import { BRAND_NAME } from '../config/brand.ts'

export function NotFound() {
  const t = useT()
  usePageTitle(t('pageTitles.notFound', { app: BRAND_NAME }))
  return (
    <AppShell className="not-found">
      <Paper className="not-found__paper" receipt>
        <p className="eyebrow"><span className="eyebrow__dot" />{t('notFound.eyebrow')}</p>
        <Stamp animate text={t('notFound.code')} tone="red" />
        <h1>{t('notFound.title')}</h1>
        <p>{t('notFound.description')}</p>
        <Link className="button button--primary" to="/">
          <ArrowLeft aria-hidden="true" className="not-found__arrow" size={18} strokeWidth={1.75} />
          {t('notFound.home')}
        </Link>
      </Paper>
    </AppShell>
  )
}

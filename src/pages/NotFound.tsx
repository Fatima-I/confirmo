import { ArrowLeft } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'

export function NotFound() {
  const t = useT()
  const navigate = useNavigate()
  return (
    <AppShell className="not-found">
      <Paper className="not-found__paper" receipt>
        <p className="eyebrow"><span className="eyebrow__dot" />{t('notFound.eyebrow')}</p>
        <Stamp text={t('notFound.code')} tone="red" />
        <h1>{t('notFound.title')}</h1>
        <p>{t('notFound.description')}</p>
        <Button onClick={() => navigate('/')}>
          <ArrowLeft aria-hidden="true" size={18} /> {t('notFound.home')}
        </Button>
      </Paper>
    </AppShell>
  )
}

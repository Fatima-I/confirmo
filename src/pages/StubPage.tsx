import { useT } from '../i18n/hooks.ts'
import { Divider } from '../components/ui/Divider.tsx'
import { Ltr } from '../components/ui/Ltr.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { Stamp } from '../components/ui/Stamp.tsx'

interface StubPageProps {
  title: string
  status: string
  route?: string
}

export function StubPage({ route, status, title }: StubPageProps) {
  const t = useT()
  return (
    <div className="stub-page">
      <p className="eyebrow"><span className="eyebrow__dot" />{t('stub.beingBuilt')}</p>
      <h1>{title}</h1>
      <Paper className="stub-card" receipt>
        <Stamp text={t('stub.beingBuilt')} tone="red" />
        <p className="stub-card__status">{status}</p>
        <Divider />
        <p className="stub-card__route-label">{t('common.route')}</p>
        <Ltr className="stub-card__route">{route ?? '—'}</Ltr>
      </Paper>
    </div>
  )
}

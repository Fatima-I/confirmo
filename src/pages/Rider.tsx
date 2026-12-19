import { useParams } from 'react-router-dom'
import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { StubPage } from './StubPage.tsx'

export function Rider() {
  const { token } = useParams()
  const t = useT()
  return <AppShell><StubPage title={t('rider.title')} status={t('rider.status')} route={token} /></AppShell>
}

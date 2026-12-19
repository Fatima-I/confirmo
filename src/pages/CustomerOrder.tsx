import { useParams } from 'react-router-dom'
import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { StubPage } from './StubPage.tsx'

export function CustomerOrder() {
  const { orderId } = useParams()
  const t = useT()
  return <AppShell><StubPage title={t('customerOrder.title')} status={t('customerOrder.status')} route={orderId} /></AppShell>
}

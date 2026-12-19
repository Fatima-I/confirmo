import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { StubPage } from './StubPage.tsx'

export function NewOrder() {
  const t = useT()
  return <AppShell><StubPage title={t('newOrder.title')} status={t('newOrder.status')} route="/new" /></AppShell>
}

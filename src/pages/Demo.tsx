import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { StubPage } from './StubPage.tsx'

export function Demo() {
  const t = useT()
  return <AppShell><StubPage title={t('demo.title')} status={t('demo.status')} route="/demo" /></AppShell>
}

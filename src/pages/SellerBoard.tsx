import { useParams } from 'react-router-dom'
import { useT } from '../i18n/hooks.ts'
import { AppShell } from '../components/layout/AppShell.tsx'
import { StubPage } from './StubPage.tsx'

export function SellerBoard() {
  const { secret } = useParams()
  const t = useT()
  return <AppShell><StubPage title={t('sellerBoard.title')} status={t('sellerBoard.status')} route={secret} /></AppShell>
}

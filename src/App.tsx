import { Route, Routes } from 'react-router-dom'
import { Analytics } from '@vercel/analytics/react'
import { isSupabaseConfigured } from './lib/supabase.ts'
import { useT } from './i18n/hooks.ts'
import { BRAND_NAME } from './config/brand.ts'
import { usePageTitle } from './hooks/usePageTitle.ts'
import { ErrorState } from './components/ui/ErrorState.tsx'
import { CustomerOrder } from './pages/CustomerOrder.tsx'
import { Demo } from './pages/Demo.tsx'
import { Landing } from './pages/Landing.tsx'
import { NewOrder } from './pages/NewOrder.tsx'
import { NotFound } from './pages/NotFound.tsx'
import { Rider } from './pages/Rider.tsx'
import { SellerBoard } from './pages/SellerBoard.tsx'
import { NewOrderPage } from './pages/seller/NewOrderPage.tsx'
import { ParcelSlipPage } from './pages/seller/ParcelSlipPage.tsx'
import { SellerRoute } from './pages/seller/SellerLayout.tsx'
import { SettingsPage } from './pages/seller/SettingsPage.tsx'

function AppRoutes() {
  return (
    <>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/new" element={<NewOrder />} />
        <Route path="/s/:secret" element={<SellerRoute />}>
          <Route index element={<SellerBoard />} />
          <Route path="new" element={<NewOrderPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="slip/:orderId" element={<ParcelSlipPage />} />
        </Route>
        <Route path="/o/:orderId" element={<CustomerOrder />} />
        <Route path="/r/:token" element={<Rider />} />
        <Route path="/demo" element={<Demo />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Analytics />
    </>
  )
}

function ConfigurationError() {
  const t = useT()
  usePageTitle(t('pageTitles.setupError', { app: BRAND_NAME }))
  return <main className="config-error"><ErrorState message={t('errors.supabaseMissing')} /></main>
}

function App() {
  return isSupabaseConfigured()
    ? <AppRoutes />
    : <ConfigurationError />
}

export default App

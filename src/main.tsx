import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { LanguageProvider } from './i18n/index.tsx'
import { ToastProvider } from './components/ui/Toast.tsx'
import { AppErrorBoundary } from './components/layout/AppErrorBoundary.tsx'
import { OfflineBar } from './components/layout/OfflineBar.tsx'
import { BrowserRouter } from 'react-router-dom'

// A promise that failed without a handler: log it for debugging, show nothing. Every user-facing
// request already reports its own error inline.
window.addEventListener('unhandledrejection', (event) => {
  event.preventDefault()
  console.error(event.reason)
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <LanguageProvider>
        <OfflineBar />
        <BrowserRouter>
          <ToastProvider>
            <App />
          </ToastProvider>
        </BrowserRouter>
      </LanguageProvider>
    </AppErrorBoundary>
  </StrictMode>,
)

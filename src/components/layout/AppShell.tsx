import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { BRAND_NAME } from '../../config/brand.ts'
import { useT } from '../../i18n/hooks.ts'
import { LanguageToggle } from '../ui/LanguageToggle.tsx'

interface AppShellProps {
  children: ReactNode
  className?: string
}

export function AppShell({ children, className = '' }: AppShellProps) {
  const t = useT()
  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header__inner">
          <Link className="wordmark" to="/" aria-label={`${BRAND_NAME} — ${t('nav.home')}`}>{BRAND_NAME}</Link>
          <LanguageToggle />
        </div>
      </header>
      <main className={`page-container ${className}`.trim()}>{children}</main>
      <footer className="site-footer">
        <span className="site-footer__rule" aria-hidden="true" />
        <span className="site-footer__brand">{BRAND_NAME}</span>
      </footer>
    </div>
  )
}

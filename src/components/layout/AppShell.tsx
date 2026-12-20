import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import { BRAND_NAME } from '../../config/brand.ts'
import { useT } from '../../i18n/hooks.ts'
import { isEmbedded } from '../../lib/embed.ts'
import { LanguageToggle } from '../ui/LanguageToggle.tsx'

interface AppShellProps {
  children: ReactNode
  className?: string
  /** Replaces the default footer line. */
  footer?: ReactNode
}

export function AppShell({ children, className = '', footer }: AppShellProps) {
  const t = useT()

  // Inside the /demo frames the demo page owns the header, wordmark and language toggle. A page's own
  // footer (the customer page's "Made with" line) still shows; the default brand footer does not.
  if (isEmbedded()) {
    return (
      <div className="app-shell app-shell--embedded">
        <main className={`page-container ${className}`.trim()}>{children}</main>
        {footer && <footer className="site-footer site-footer--custom">{footer}</footer>}
      </div>
    )
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="site-header__inner">
          <Link className="wordmark" to="/" aria-label={`${BRAND_NAME} — ${t('nav.home')}`}>{BRAND_NAME}</Link>
          <LanguageToggle />
        </div>
      </header>
      <main className={`page-container ${className}`.trim()}>{children}</main>
      {footer ? (
        <footer className="site-footer site-footer--custom">{footer}</footer>
      ) : (
        <footer className="site-footer">
          <span className="site-footer__rule" aria-hidden="true" />
          <span className="site-footer__brand">{BRAND_NAME}</span>
        </footer>
      )}
    </div>
  )
}

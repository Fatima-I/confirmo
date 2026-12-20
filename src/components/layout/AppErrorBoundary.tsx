import { Component, type ErrorInfo, type ReactNode } from 'react'
import { RotateCw } from 'lucide-react'
import { BRAND_NAME } from '../../config/brand.ts'
import { usePageTitle } from '../../hooks/usePageTitle.ts'
import { translate } from '../../i18n/translate.ts'
import type { Lang } from '../../i18n/types.ts'
import { Stamp } from '../ui/Stamp.tsx'

/** The page language without the language context, which may be what failed. */
function storedLanguage(): Lang {
  try {
    return window.localStorage.getItem('confirmo.lang') === 'ur' ? 'ur' : 'en'
  } catch {
    return 'en'
  }
}

/** Full-page fallback. Uses no context (language, router, toasts), so it renders even if those broke. */
function CrashPage() {
  const lang = storedLanguage()
  const say = (key: Parameters<typeof translate>[1]) => translate(lang, key, { app: BRAND_NAME })
  usePageTitle(say('pageTitles.crashed'))

  return (
    <div className="app-crash" dir={lang === 'ur' ? 'rtl' : 'ltr'} lang={lang}>
      <header className="app-crash__header">
        <a className="wordmark" href="/">{BRAND_NAME}</a>
      </header>
      <main className="app-crash__main">
        <section className="paper paper--receipt app-crash__paper" aria-labelledby="app-crash-title">
          <p className="eyebrow"><span className="eyebrow__dot" />{say('appError.eyebrow')}</p>
          <Stamp text={say('appError.stamp')} tone="red" />
          <h1 id="app-crash-title">{say('appError.title')}</h1>
          <p>{say('appError.body')}</p>
          <div className="app-crash__actions">
            <button className="button button--primary" onClick={() => window.location.reload()} type="button">
              <RotateCw aria-hidden="true" size={18} strokeWidth={1.75} />
              {say('appError.reload')}
            </button>
            <a className="button button--ghost" href="/">{say('appError.home')}</a>
          </div>
        </section>
      </main>
    </div>
  )
}

interface AppErrorBoundaryProps {
  children: ReactNode
}

interface AppErrorBoundaryState {
  failed: boolean
}

/** Catches render errors anywhere below it and shows the designed fallback instead of a blank page. */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error(error, info.componentStack)
  }

  render() {
    return this.state.failed ? <CrashPage /> : this.props.children
  }
}

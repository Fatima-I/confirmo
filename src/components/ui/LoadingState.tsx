import { LoaderCircle } from 'lucide-react'
import { useT } from '../../i18n/hooks.ts'

interface LoadingStateProps {
  /** Replaces the generic "Loading…" line. */
  message?: string
}

export function LoadingState({ message }: LoadingStateProps) {
  const t = useT()
  return (
    <div className="state-card" role="status" aria-live="polite">
      <LoaderCircle className="state-card__icon state-card__spinner" aria-hidden="true" size={24} />
      <p>{message ?? t('common.loading')}</p>
    </div>
  )
}

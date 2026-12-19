import type { ReactNode } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { Button } from './Button.tsx'

interface ErrorStateProps {
  message: string
  onRetry?: () => void
  action?: ReactNode
}

export function ErrorState({ action, message, onRetry }: ErrorStateProps) {
  const t = useT()
  return (
    <div className="state-card state-card--error" role="alert">
      <span className="state-card__mark" aria-hidden="true">!</span>
      <p>{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>{t('common.retry')}</Button>}
      {action}
    </div>
  )
}

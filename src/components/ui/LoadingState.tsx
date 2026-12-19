import { LoaderCircle } from 'lucide-react'
import { useT } from '../../i18n/hooks.ts'

export function LoadingState() {
  const t = useT()
  return (
    <div className="state-card" role="status" aria-live="polite">
      <LoaderCircle className="state-card__icon state-card__spinner" aria-hidden="true" size={24} />
      <p>{t('common.loading')}</p>
    </div>
  )
}

import type { HTMLAttributes } from 'react'
import { useT } from '../../i18n/hooks.ts'
import { Ltr } from './Ltr.tsx'

interface MoneyProps extends HTMLAttributes<HTMLSpanElement> {
  amount: number
}

export function Money({ amount, className = '', ...props }: MoneyProps) {
  const t = useT()
  const formatted = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 }).format(amount)
  return <Ltr className={`money ${className}`.trim()} {...props}>{t('common.rupees')} {formatted}</Ltr>
}

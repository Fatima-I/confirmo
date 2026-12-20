import { Button } from './ui/Button.tsx'
import { Ltr } from './ui/Ltr.tsx'
import { useT } from '../i18n/hooks.ts'
import { formatPkPhone } from '../lib/phone.ts'
import { isWalletType } from '../lib/paymentMethods.ts'
import type { PaymentAccount } from '../lib/types.ts'

interface PaymentAccountCardsProps {
  accounts: PaymentAccount[]
  /** Copies a value; when left out (for example inside a printed receipt) no Copy buttons show. */
  onCopy?: (value: string) => void
  className?: string
}

/** One card per account a customer can pay into: name, account title and number, each copyable. */
export function PaymentAccountCards({ accounts, className = '', onCopy }: PaymentAccountCardsProps) {
  const t = useT()
  if (!accounts.length) return null

  return (
    <ul className={`pay-account-cards ${className}`.trim()}>
      {accounts.map((account, index) => {
        const name = account.type === 'other' && account.label ? account.label : t(`paymentAccounts.types.${account.type}`)
        const number = isWalletType(account.type) ? formatPkPhone(account.account_number) : account.account_number
        const rows: { key: string; label: string; display: string; copy: string; ltr: boolean }[] = []
        if (account.bank_name) {
          rows.push({ key: 'bank', label: t('customerOrder.bankName'), display: account.bank_name, copy: account.bank_name, ltr: false })
        }
        if (account.account_title) {
          rows.push({ key: 'title', label: t('customerOrder.accountTitle'), display: account.account_title, copy: account.account_title, ltr: false })
        }
        rows.push({
          key: 'number',
          label: isWalletType(account.type) ? t('customerOrder.walletNumber') : t('customerOrder.accountNumber'),
          display: number,
          copy: account.account_number.replace(/\s+/g, isWalletType(account.type) ? '' : ' ').trim(),
          ltr: true,
        })
        return (
          <li className="pay-account-card" key={`${account.type}-${index}`}>
            <p className="pay-account-card__name" dir="auto">{name}</p>
            <dl className="pay-account-card__rows">
              {rows.map((row) => (
                <div className={`pay-account-card__row pay-account-card__row--${row.key}`} key={row.key}>
                  <dt>{row.label}</dt>
                  <dd>{row.ltr ? <Ltr>{row.display}</Ltr> : <span dir="auto">{row.display}</span>}</dd>
                  {onCopy && row.key !== 'bank' && (
                    <Button
                      aria-label={t('customerOrder.copyPayment', { label: `${name}: ${row.label}` })}
                      className="pay-account-card__copy"
                      onClick={() => onCopy(row.copy)}
                      type="button"
                      variant="secondary"
                    >
                      {t('common.copy')}
                    </Button>
                  )}
                </div>
              ))}
            </dl>
          </li>
        )
      })}
    </ul>
  )
}

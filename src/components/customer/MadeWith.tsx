import { Link } from 'react-router-dom'
import { BRAND_NAME } from '../../config/brand.ts'
import { useT } from '../../i18n/hooks.ts'
import { isEmbedded } from '../../lib/embed.ts'

/** Quiet "Made with" line at the foot of the customer page. Plain text inside the /demo frame. */
export function MadeWithFooter() {
  const t = useT()
  const text = t('madeWith.line', { app: BRAND_NAME })
  return (
    <footer className="made-with">
      {isEmbedded()
        ? <p className="made-with__text">{text}</p>
        : <Link className="made-with__link" to="/">{text}</Link>}
    </footer>
  )
}

/** The same line, printed at the bottom of the receipt. Hidden on screen, where the footer shows it. */
export function MadeWithPrintLine() {
  const t = useT()
  return <p aria-hidden="true" className="made-with-print">{t('madeWith.line', { app: BRAND_NAME })}</p>
}

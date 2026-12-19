import { useLang, useT } from '../../i18n/hooks.ts'

export function LanguageToggle() {
  const { lang, setLang } = useLang()
  const t = useT()
  return (
    <div className="language-toggle" role="group" aria-label={t('nav.language')}>
      <button
        type="button"
        aria-pressed={lang === 'en'}
        onClick={() => setLang('en')}
      >
        {t('language.english')}
      </button>
      <span aria-hidden="true">/</span>
      <button
        type="button"
        aria-pressed={lang === 'ur'}
        onClick={() => setLang('ur')}
      >
        {t('language.urdu')}
      </button>
    </div>
  )
}

import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { AppShell } from '../components/layout/AppShell.tsx'
import { PaymentTermsEditor } from '../components/PaymentTermsEditor.tsx'
import { ShopColourPicker } from '../components/seller/ShopColourPicker.tsx'
import { Button } from '../components/ui/Button.tsx'
import { Field } from '../components/ui/Field.tsx'
import { LoadingState } from '../components/ui/LoadingState.tsx'
import { Paper } from '../components/ui/Paper.tsx'
import { useLang, useT } from '../i18n/hooks.ts'
import type { Lang } from '../i18n/types.ts'
import { ApiError, createShop, sellerGetShop } from '../lib/api.ts'
import { emptyPaymentTerms, isPaymentTermsValid, paymentTermsResult, type PaymentTermsValue } from '../lib/paymentTerms.ts'
import { isValidPkPhone, normalizePkPhone, toWhatsAppNumber } from '../lib/phone.ts'
import { clearSellerSecret, getSellerSecret, sellerPagePath, setSellerSession } from '../lib/sellerSession.ts'
import { SHOP_COLOURS } from '../lib/shopOptions.ts'
import { savedShopName } from '../lib/shopList.ts'
import type { ApiErrorCode } from '../lib/types.ts'
import type { NewOrderLocationState } from './seller/NewOrderPage.tsx'
import { usePageTitle } from '../hooks/usePageTitle.ts'
import { BRAND_NAME } from '../config/brand.ts'

type CheckState = 'checking' | 'setup' | { redirect: string }

function apiErrorCode(error: unknown): ApiErrorCode {
  return error instanceof ApiError ? error.code : 'unknown'
}

/**
 * /new: first-time shop setup. With a working stored seller link it forwards to that shop's
 * order builder; with ?new=1 it always shows the form so a second shop can be added.
 */
export function NewOrder() {
  const t = useT()
  usePageTitle(t('pageTitles.newShop', { app: BRAND_NAME }))
  const { lang } = useLang()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const addingShop = searchParams.get('new') === '1'
  const [storedSecret, setStoredSecret] = useState<string | null>(() => getSellerSecret())
  const [check, setCheck] = useState<CheckState>(() => (addingShop || !getSellerSecret() ? 'setup' : 'checking'))
  const [setupError, setSetupError] = useState<ApiErrorCode | null>(null)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupAttempted, setSetupAttempted] = useState(false)
  const [shopName, setShopName] = useState('')
  const [shopPhone, setShopPhone] = useState('')
  const [shopColour, setShopColour] = useState<string>(SHOP_COLOURS[0].value)
  const [shopLanguage, setShopLanguage] = useState<Lang>(lang)
  const [terms, setTerms] = useState<PaymentTermsValue>(emptyPaymentTerms)

  useEffect(() => {
    if (check !== 'checking' || !storedSecret) return
    let active = true
    sellerGetShop({ secret: storedSecret })
      .then(() => {
        if (active) setCheck({ redirect: sellerPagePath(storedSecret, 'new') })
      })
      .catch((error: unknown) => {
        if (!active) return
        if (apiErrorCode(error) === 'invalid_secret') {
          clearSellerSecret()
          setStoredSecret(null)
          setCheck('setup')
          return
        }
        // Offline or a server hiccup: the seller pages show their own retry screen.
        setCheck({ redirect: sellerPagePath(storedSecret, 'new') })
      })
    return () => {
      active = false
    }
  }, [check, storedSecret])

  if (typeof check === 'object') return <Navigate replace to={check.redirect} />
  if (check === 'checking') {
    return <AppShell><div className="new-order-state"><LoadingState /></div></AppShell>
  }

  const focusFirstSetupError = () => {
    window.setTimeout(() => {
      const invalid = document.querySelector<HTMLElement>('.shop-setup__form [aria-invalid="true"]')
      if (invalid) invalid.focus()
      else document.querySelector('.shop-setup__form .field__error')?.scrollIntoView({ block: 'center' })
    }, 0)
  }

  const handleShopSetup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSetupAttempted(true)
    setSetupError(null)
    const trimmedName = shopName.trim()
    const normalizedPhone = normalizePkPhone(shopPhone)
    const whatsapp = normalizedPhone ? toWhatsAppNumber(normalizedPhone) : null
    if (!trimmedName || trimmedName.length > 60 || !whatsapp || !isPaymentTermsValid(terms)) {
      focusFirstSetupError()
      return
    }

    setSetupLoading(true)
    try {
      const result = await createShop({
        name: trimmedName,
        color: shopColour,
        logo: null,
        whatsapp,
        language: shopLanguage,
        expiry_hours: 48,
        ...paymentTermsResult(terms),
      })
      const stored = setSellerSession(result.secret, result.shop.name)
      const state: NewOrderLocationState = { storageFailed: !stored }
      navigate(sellerPagePath(result.secret, 'new'), { state })
    } catch (error) {
      setSetupError(apiErrorCode(error))
      setSetupLoading(false)
    }
  }

  const backName = addingShop && storedSecret ? savedShopName(storedSecret) : null

  return (
    <AppShell className="new-order new-order--setup">
      <section className="shop-setup">
        {addingShop && storedSecret && (
          <Link className="link-button shop-setup__back" to={sellerPagePath(storedSecret)}>
            <ArrowLeft aria-hidden="true" className="flip-rtl" size={18} strokeWidth={1.75} />
            <span>{backName ? t('newOrder.backToShop', { shop: backName }) : t('newOrder.backToMyShop')}</span>
          </Link>
        )}
        <p className="eyebrow">{t('newOrder.title')}</p>
        <h1>{addingShop ? t('newOrder.addShopTitle') : t('newOrder.setupTitle')}</h1>
        <p className="shop-setup__intro">{t('newOrder.setupIntro')}</p>
        <Paper className="shop-setup__paper">
          <form className="shop-setup__form" onSubmit={(event) => void handleShopSetup(event)} noValidate>
            <div className="shop-setup__columns">
              <div className="shop-setup__column">
                <h2 className="shop-setup__column-title">{t('newOrder.shopSectionTitle')}</h2>
                <Field
                  id="shop-name"
                  label={t('newOrder.shopName')}
                  hint={t('newOrder.shopNameHint')}
                  error={setupAttempted && !shopName.trim() ? t('newOrder.shopNameRequired') : undefined}
                  inputProps={{
                    autoComplete: 'organization',
                    maxLength: 60,
                    onChange: (event) => setShopName(event.target.value),
                    required: true,
                    value: shopName,
                  }}
                />
                <Field
                  id="shop-whatsapp"
                  label={t('newOrder.whatsappNumber')}
                  hint={t('newOrder.whatsappHint')}
                  error={setupAttempted && !isValidPkPhone(shopPhone) ? t('newOrder.invalidPhone') : undefined}
                  dir="ltr"
                  inputProps={{
                    autoComplete: 'tel',
                    inputMode: 'tel',
                    onChange: (event) => setShopPhone(event.target.value),
                    placeholder: t('newOrder.phonePlaceholder'),
                    required: true,
                    value: shopPhone,
                  }}
                />
                <ShopColourPicker onChange={setShopColour} value={shopColour} />
                <Field
                  as="select"
                  id="shop-language"
                  label={t('newOrder.languageCustomers')}
                  inputProps={{
                    onChange: (event) => setShopLanguage(event.target.value as Lang),
                    value: shopLanguage,
                  }}
                >
                  <option value="en">{t('newOrder.englishOption')}</option>
                  <option value="ur">{t('newOrder.urduOption')}</option>
                </Field>
              </div>

              <div className="shop-setup__column shop-setup__column--payment">
                <PaymentTermsEditor idPrefix="setup" onChange={setTerms} showErrors={setupAttempted} value={terms} />
              </div>
            </div>

            <div className="shop-setup__footer">
              {setupError && <p className="new-order__error" role="alert">{t(`errors.${setupError}`)}</p>}
              <Button className="shop-setup__submit" loading={setupLoading} type="submit">
                {t('newOrder.startWithoutAccount')}
              </Button>
            </div>
          </form>
        </Paper>
      </section>
    </AppShell>
  )
}

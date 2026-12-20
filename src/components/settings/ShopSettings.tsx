import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { ImageUp, Trash2 } from 'lucide-react'
import { SaveRow, SettingsSection } from './SettingsSection.tsx'
import { ShopColourPicker } from '../seller/ShopColourPicker.tsx'
import { Button } from '../ui/Button.tsx'
import { Field } from '../ui/Field.tsx'
import { useSaveState } from '../../hooks/useSaveState.ts'
import { useSeller } from '../../hooks/useSeller.ts'
import { useT } from '../../i18n/hooks.ts'
import type { Lang } from '../../i18n/types.ts'
import { sellerUpdateShop } from '../../lib/api.ts'
import { ImagePrepareError, prepareLogo, type ImageError } from '../../lib/image.ts'
import { formatPkPhone, isValidPkPhone, normalizePkPhone, toWhatsAppNumber } from '../../lib/phone.ts'
import { EXPIRY_HOURS, expiryLabelKey, nearestExpiry } from '../../lib/shopOptions.ts'
import type { SellerUpdateShopArgs } from '../../lib/types.ts'

type ShopPatch = SellerUpdateShopArgs['patch']

export function ShopSettings() {
  const t = useT()
  const { secret, shop, updateShop } = useSeller()
  const { reset, run, state } = useSaveState()
  const [name, setName] = useState(shop.name)
  const [phone, setPhone] = useState(() => formatPkPhone(shop.whatsapp))
  const [colour, setColour] = useState(shop.color)
  const [language, setLanguage] = useState<Lang>(shop.language)
  const [expiry, setExpiry] = useState<number>(() => nearestExpiry(shop.default_expiry_hours))
  const [logo, setLogo] = useState<string | null>(shop.logo)
  const [logoError, setLogoError] = useState<ImageError | null>(null)
  const [logoWorking, setLogoWorking] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const trimmedName = name.trim()
  const whatsapp = isValidPkPhone(phone) ? toWhatsAppNumber(normalizePkPhone(phone)) : null
  const nameError = !trimmedName ? t('newOrder.shopNameRequired') : null
  const phoneError = !whatsapp ? t('newOrder.invalidPhone') : null

  const patch: ShopPatch = {}
  if (trimmedName && trimmedName !== shop.name) patch.name = trimmedName
  if (whatsapp && whatsapp !== shop.whatsapp) patch.whatsapp = whatsapp
  if (colour !== shop.color) patch.color = colour
  if (language !== shop.language) patch.language = language
  if (expiry !== shop.default_expiry_hours) patch.default_expiry_hours = expiry
  if (logo !== shop.logo) patch.logo = logo
  const hasInvalid = Boolean(nameError || phoneError)
  const unchanged = Object.keys(patch).length === 0 && !hasInvalid

  const edit = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value)
    reset()
  }

  const chooseLogo = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setLogoError(null)
    setLogoWorking(true)
    try {
      setLogo(await prepareLogo(file))
      reset()
    } catch (error) {
      setLogoError(error instanceof ImagePrepareError ? error.code : 'failed')
    } finally {
      setLogoWorking(false)
    }
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttempted(true)
    if (hasInvalid || unchanged) return
    await run(async () => {
      updateShop(await sellerUpdateShop({ secret, patch }))
    })
  }

  return (
    <SettingsSection id="shop" label={t('settings.shopLabel')} title={t('settings.shopTitle')}>
      <form className="settings-form" noValidate onSubmit={(event) => void submit(event)}>
        <Field
          error={attempted ? nameError ?? undefined : undefined}
          hint={t('newOrder.shopNameHint')}
          id="settings-shop-name"
          inputProps={{
            autoComplete: 'organization',
            maxLength: 60,
            onChange: (event) => edit(setName)(event.target.value),
            value: name,
          }}
          label={t('newOrder.shopName')}
        />
        <Field
          dir="ltr"
          error={attempted ? phoneError ?? undefined : undefined}
          hint={t('newOrder.whatsappHint')}
          id="settings-shop-whatsapp"
          inputProps={{
            autoComplete: 'tel',
            inputMode: 'tel',
            onChange: (event) => edit(setPhone)(event.target.value),
            placeholder: t('newOrder.phonePlaceholder'),
            value: phone,
          }}
          label={t('newOrder.whatsappNumber')}
        />
        <ShopColourPicker onChange={edit(setColour)} value={colour} />
        <Field
          as="select"
          id="settings-shop-language"
          inputProps={{ onChange: (event) => edit(setLanguage)(event.target.value as Lang), value: language }}
          label={t('newOrder.languageCustomers')}
        >
          <option value="en">{t('newOrder.englishOption')}</option>
          <option value="ur">{t('newOrder.urduOption')}</option>
        </Field>
        <Field
          as="select"
          hint={t('settings.expiryHint')}
          id="settings-shop-expiry"
          inputProps={{ onChange: (event) => edit(setExpiry)(Number(event.target.value)), value: expiry }}
          label={t('settings.defaultExpiry')}
        >
          {EXPIRY_HOURS.map((hours) => (
            <option key={hours} value={hours}>{t(expiryLabelKey(hours))}</option>
          ))}
        </Field>

        <div className="settings-logo">
          <p className="field__label" id="settings-logo-label">{t('settings.logo')}</p>
          <div className="settings-logo__row">
            <div className="settings-logo__preview">
              {logo
                ? <img alt={t('settings.logoPreview')} src={logo} />
                : <span>{t('settings.noLogo')}</span>}
            </div>
            <div className="settings-logo__actions">
              <input
                accept="image/avif,image/bmp,image/gif,image/jpeg,image/png,image/webp"
                aria-labelledby="settings-logo-label"
                className="visually-hidden"
                onChange={(event) => void chooseLogo(event)}
                ref={fileRef}
                tabIndex={-1}
                type="file"
              />
              <Button loading={logoWorking} onClick={() => fileRef.current?.click()} type="button" variant="secondary">
                <ImageUp aria-hidden="true" size={18} strokeWidth={1.75} />
                {logo ? t('settings.changeLogo') : t('settings.uploadLogo')}
              </Button>
              {logo && (
                <Button onClick={() => edit(setLogo)(null)} type="button" variant="ghost">
                  <Trash2 aria-hidden="true" size={18} strokeWidth={1.75} />
                  {t('settings.removeLogo')}
                </Button>
              )}
            </div>
          </div>
          <span className="field__hint">{t('settings.logoHint')}</span>
          {logoError && (
            <p className="field__error" role="alert">
              {t(logoError === 'not_image'
                ? 'settings.logoNotImage'
                : logoError === 'too_large'
                  ? 'settings.logoTooLarge'
                  : 'settings.logoFailed')}
            </p>
          )}
        </div>

        <SaveRow
          invalidMessage={attempted && hasInvalid ? t('settings.fixFields') : null}
          state={state}
          unchanged={unchanged}
        />
      </form>
    </SettingsSection>
  )
}

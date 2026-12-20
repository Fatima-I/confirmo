import type {
  InputHTMLAttributes,
  ReactNode,
  Ref,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react'
import { useLang } from '../../i18n/hooks.ts'

interface FieldBase {
  id: string
  label: string
  hint?: string
  error?: string
  dir?: 'auto' | 'ltr' | 'rtl'
  className?: string
}

type InputFieldProps = FieldBase & {
  as?: 'input'
  inputProps?: InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLInputElement> }
  children?: never
}

type TextareaFieldProps = FieldBase & {
  as: 'textarea'
  inputProps?: TextareaHTMLAttributes<HTMLTextAreaElement> & { ref?: Ref<HTMLTextAreaElement> }
  children?: never
}

type SelectFieldProps = FieldBase & {
  as: 'select'
  inputProps?: SelectHTMLAttributes<HTMLSelectElement> & { ref?: Ref<HTMLSelectElement> }
  children: ReactNode
}

export type FieldProps = InputFieldProps | TextareaFieldProps | SelectFieldProps

export function Field(props: FieldProps) {
  const { className = '', dir, error, hint, id, label } = props
  const { lang } = useLang()
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  const commonProps = {
    id,
    dir: dir ?? (lang === 'ur' ? 'rtl' : 'ltr'),
    'aria-invalid': Boolean(error),
    'aria-describedby': describedBy,
    className: 'field__control',
  }
  const control = props.as === 'textarea'
    ? <textarea {...commonProps} {...props.inputProps} />
    : props.as === 'select'
      ? <select {...commonProps} {...props.inputProps}>{props.children}</select>
      : <input {...commonProps} {...props.inputProps} />

  return (
    <div className={`field ${className}`.trim()}>
      <label className="field__label" htmlFor={id}>{label}</label>
      {control}
      {hint && <span className="field__hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="field__error" id={`${id}-error`}>{error}</span>}
    </div>
  )
}

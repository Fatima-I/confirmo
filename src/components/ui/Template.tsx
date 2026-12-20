import { Fragment, type ReactNode } from 'react'

interface TemplateProps {
  /** A translated string that still holds {placeholders}, e.g. t('key') called without values. */
  text: string
  values: Record<string, ReactNode>
}

/** Fills {placeholders} in a translated string with React nodes such as <Money />. */
export function Template({ text, values }: TemplateProps) {
  const parts = text.split(/(\{\w+\})/g)
  return (
    <>
      {parts.map((part, index) => {
        const match = /^\{(\w+)\}$/.exec(part)
        const value = match ? values[match[1]] : undefined
        return <Fragment key={index}>{match && value !== undefined ? value : part}</Fragment>
      })}
    </>
  )
}

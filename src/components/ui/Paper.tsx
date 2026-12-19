import type { HTMLAttributes, ReactNode } from 'react'

interface PaperProps extends HTMLAttributes<HTMLElement> {
  children: ReactNode
  receipt?: boolean
  as?: 'article' | 'section' | 'div'
}

export function Paper({ as: Element = 'section', children, className = '', receipt = false, ...props }: PaperProps) {
  return (
    <Element className={`paper${receipt ? ' paper--receipt' : ''} ${className}`.trim()} {...props}>
      {children}
    </Element>
  )
}

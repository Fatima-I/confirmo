import type { HTMLAttributes, ReactNode } from 'react'

interface LtrProps extends HTMLAttributes<HTMLSpanElement> {
  children: ReactNode
}

export function Ltr({ children, className = '', ...props }: LtrProps) {
  return <span dir="ltr" className={`ltr ${className}`.trim()} {...props}>{children}</span>
}

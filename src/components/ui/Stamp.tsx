import { useId } from 'react'

export type StampTone = 'red' | 'green' | 'saffron'

interface StampProps {
  text: string
  tone?: StampTone
  animate?: boolean
}

export function Stamp({ animate = false, text, tone = 'red' }: StampProps) {
  const filterId = `stamp-rough-edge-${useId().replaceAll(':', '')}`
  return (
    <span className={`stamp stamp--${tone}${animate ? ' stamp--animate' : ''}`} role="img" aria-label={text}>
      <svg aria-hidden="true" viewBox="0 0 180 72" focusable="false">
        <defs>
          <filter id={filterId} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence baseFrequency="0.07" numOctaves="2" seed="3" type="fractalNoise" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.5" />
          </filter>
        </defs>
        <g filter={`url(#${filterId})`}>
          <rect x="5" y="5" width="170" height="62" rx="3" />
          <rect x="10" y="10" width="160" height="52" rx="2" />
          <text x="90" y="44" textAnchor="middle">{text}</text>
        </g>
      </svg>
    </span>
  )
}

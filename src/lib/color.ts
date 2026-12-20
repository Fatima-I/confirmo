const PAPER = '#F4EDDC'
const INK = '#1F1D18'

function channels(hex: string): [number, number, number] | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/** WCAG relative luminance of a #RRGGBB colour. */
export function relativeLuminance(hex: string): number {
  const rgb = channels(hex)
  if (!rgb) return 0
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

/** Ink or paper, whichever reads better on the given background. */
export function readableTextOn(background: string): string {
  return contrastRatio(background, INK) >= contrastRatio(background, PAPER) ? INK : PAPER
}

/**
 * The shop colour when it can be read as text on paper (4.5:1 or better), otherwise ink.
 * A light brand colour such as saffron still shows as a bar or swatch, never as faint text.
 */
export function shopTextColour(colour: string): string {
  return channels(colour) && contrastRatio(colour, PAPER) >= 4.5 ? colour : INK
}

/** A safe CSS colour for decorative marks (bars, swatches); falls back to green for bad input. */
export function shopAccentColour(colour: string): string {
  return channels(colour) ? colour : '#17624A'
}

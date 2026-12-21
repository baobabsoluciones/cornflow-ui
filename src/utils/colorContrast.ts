/**
 * colorContrast.ts — Colours as numbers: reading a CSS colour, mixing two, and choosing a text
 * colour that can be read on a background (WCAG 2 contrast).
 */

/** Red, green and blue, each from 0 to 255. */
export type Rgb = [number, number, number]

/** The contrast WCAG AA asks of normal text. */
export const AA_CONTRAST = 4.5

const BLACK: Rgb = [0, 0, 0]
const WHITE: Rgb = [255, 255, 255]

const clamp = (value: number) => Math.min(255, Math.max(0, value))

/**
 * A CSS colour as the browser gives it back (`#rgb`, `#rrggbb`, `rgb()` / `rgba()` or
 * `color(srgb r g b)`), or null when it is none of them.
 */
export function parseCssColor(text: string | null | undefined): Rgb | null {
  const value = (text ?? '').trim().toLowerCase()
  if (!value) return null
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d).join('') : hex[1]
    return [0, 2, 4].map((at) => Number.parseInt(digits.slice(at, at + 2), 16)) as Rgb
  }
  const rgb = /^rgba?\(([^)]+)\)$/.exec(value)
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3)
    if (parts.length < 3) return null
    const channels = parts.map((part) =>
      part.endsWith('%') ? (Number.parseFloat(part) / 100) * 255 : Number.parseFloat(part),
    )
    return channels.some(Number.isNaN) ? null : (channels.map(clamp) as Rgb)
  }
  const srgb = /^color\(srgb\s+([^)]+)\)$/.exec(value)
  if (srgb) {
    const channels = srgb[1]
      .split(/[\s/]+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((part) => Number.parseFloat(part) * 255)
    if (channels.length < 3 || channels.some(Number.isNaN)) return null
    return channels.map(clamp) as Rgb
  }
  return null
}

/** `rgb(r, g, b)`, for a style. */
export function rgbText([r, g, b]: Rgb): string {
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`
}

/** `from` with `amount` (0 to 1) of `to` mixed in. */
export function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
  const share = Math.min(1, Math.max(0, amount))
  return from.map((channel, at) => channel + (to[at] - channel) * share) as Rgb
}

/** Relative luminance of a colour, from 0 (black) to 1 (white). */
export function relativeLuminance(color: Rgb): number {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Contrast between two colours, from 1 (the same) to 21 (black on white). */
export function contrastRatio(one: Rgb, other: Rgb): number {
  const a = relativeLuminance(one)
  const b = relativeLuminance(other)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/**
 * The text colour to use on `background`: the first of `preferred` (the theme's dark and light
 * text) that reaches AA, else black or white, whichever reads better. One of the two always
 * reaches AA, whatever the background.
 */
export function readableTextColor(background: Rgb, preferred: Rgb[] = []): Rgb {
  const fits = preferred.find((color) => contrastRatio(color, background) >= AA_CONTRAST)
  if (fits) return fits
  return contrastRatio(BLACK, background) >= contrastRatio(WHITE, background) ? BLACK : WHITE
}

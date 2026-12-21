import { describe, expect, test } from 'vitest'
import {
  AA_CONTRAST,
  contrastRatio,
  mixRgb,
  parseCssColor,
  readableTextColor,
  rgbText,
  type Rgb,
} from '@cornflow-ui/core/utils/colorContrast'

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]

describe('colorContrast', () => {
  test('reads the colours a browser gives', () => {
    expect(parseCssColor('#1b5e8a')).toEqual([27, 94, 138])
    expect(parseCssColor('#fff')).toEqual([255, 255, 255])
    expect(parseCssColor('rgb(27, 94, 138)')).toEqual([27, 94, 138])
    expect(parseCssColor('rgba(27 94 138 / 0.5)')).toEqual([27, 94, 138])
    expect(parseCssColor('color(srgb 1 0 0.5)')).toEqual([255, 0, 127.5])
    expect(parseCssColor('tomato')).toBeNull()
    expect(parseCssColor('')).toBeNull()
  })

  test('the ratio of black on white is 21, and of a colour on itself 1', () => {
    expect(contrastRatio(BLACK, WHITE)).toBeCloseTo(21, 5)
    expect(contrastRatio(WHITE, BLACK)).toBeCloseTo(21, 5)
    expect(contrastRatio([27, 94, 138], [27, 94, 138])).toBeCloseTo(1, 5)
  })

  test('mixes two colours by a share', () => {
    expect(mixRgb(WHITE, BLACK, 0)).toEqual(WHITE)
    expect(mixRgb(WHITE, BLACK, 1)).toEqual(BLACK)
    expect(rgbText(mixRgb(WHITE, BLACK, 0.5))).toBe('rgb(128, 128, 128)')
  })

  test('takes the first preferred text colour that reaches AA', () => {
    const text: Rgb = [33, 37, 41]
    const onPrimary: Rgb = [255, 255, 255]
    expect(readableTextColor(WHITE, [text, onPrimary])).toEqual(text)
    expect(readableTextColor([27, 94, 138], [text, onPrimary])).toEqual(onPrimary)
  })

  test('falls back to black or white when no preferred colour is readable', () => {
    const grey: Rgb = [120, 120, 120]
    const picked = readableTextColor(grey, [[110, 110, 110]])
    expect([BLACK, WHITE]).toContainEqual(picked)
    expect(contrastRatio(picked, grey)).toBeGreaterThanOrEqual(AA_CONTRAST)
  })

  test.each([
    ['the default theme', [255, 255, 255], [27, 94, 138], [33, 37, 41], [255, 255, 255]],
    ['a dark theme', [24, 26, 27], [119, 175, 221], [232, 234, 237], [16, 18, 20]],
    ['a mid-tone primary', [255, 255, 255], [118, 118, 118], [90, 90, 90], [200, 200, 200]],
    ['an orange primary', [250, 250, 250], [230, 120, 20], [40, 40, 40], [255, 255, 255]],
  ] as [string, Rgb, Rgb, Rgb, Rgb][])(
    'every tint of a heatmap has text that meets AA: %s',
    (_name, surface, primary, text, onPrimary) => {
      for (let step = 0; step <= 100; step++) {
        const tint = mixRgb(surface, primary, 0.06 + 0.94 * (step / 100))
        const color = readableTextColor(tint, [text, onPrimary])
        expect(contrastRatio(color, tint), `tint ${step}`).toBeGreaterThanOrEqual(AA_CONTRAST)
      }
    },
  )
})

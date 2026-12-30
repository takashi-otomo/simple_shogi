import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync('src/styles/tokens.css', 'utf8')
const [lightCss, darkCss] = css.split('@media (prefers-color-scheme: dark)')

/** #rrggbb か #rrggbbaa を、[赤, 緑, 青, 不透明度] にする */
function token(source: string, name: string): number[] {
  const hex = source.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})([0-9a-f]{2})?;`, 'i'))
  if (!hex) throw new Error(`--${name} がない`)
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16))
  return [r, g, b, hex[2] ? parseInt(hex[2], 16) / 255 : 1]
}

const over = ([r, g, b, a]: number[], base: number[]) =>
  [r, g, b].map((value, i) => value * a + base[i] * (1 - a))

/** WCAG 2.2 の相対輝度 */
function luminance(color: number[]): number {
  const [r, g, b] = color.map((value) => {
    const s = value / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: number[], b: number[]): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high + 0.05) / (low + 0.05)
}

describe.each([
  ['ライト', lightCss],
  ['ダーク', darkCss]
])('%s: 薄い朱色の上の文字', (_, source) => {
  it.each(['bg', 'surface', 'surface-2'])('--%s に重ねても 4.5:1 以上', (base) => {
    const background = over(token(source, 'shu-soft'), token(source, base))
    const text = token(source, 'on-shu-soft').slice(0, 3)
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5)
  })
})

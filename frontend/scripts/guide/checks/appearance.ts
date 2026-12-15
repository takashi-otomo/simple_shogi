/** 層 3: 見た目。注釈が読み取りやすいか */
import type { Check, Draft } from './types'

/** 丸数字の中心どうしがこれ未満だと近すぎる（丸数字の直径は 26px） */
export const MIN_BADGE_DISTANCE = 40
/** 1 枚の注釈がこの数以上だと多すぎる */
export const MAX_ANNOTATIONS = 6
/** 赤枠の色（highlight.ts の描画色 #EF4444） */
const FRAME_RGB = { r: 239, g: 68, b: 68 }
/** 赤枠の色との RGB の距離がこれ未満なら、赤系で見分けにくい */
const RED_DISTANCE = 110

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

/** computed style の色（rgb(...) か rgba(...)）を読む。透明や読めない値は null */
export function parseColor(value: string): Rgba | null {
  const match = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)$/.exec(
    value.trim()
  )
  if (!match) return null
  const alpha =
    match[4] === undefined
      ? 1
      : match[4].endsWith('%')
        ? parseFloat(match[4]) / 100
        : Number(match[4])
  const color = { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha }
  return color.a === 0 ? null : color
}

export function isRedLike(value: string): boolean {
  const color = parseColor(value)
  if (!color) return false
  const distance = Math.hypot(color.r - FRAME_RGB.r, color.g - FRAME_RGB.g, color.b - FRAME_RGB.b)
  return distance < RED_DISTANCE
}

export const badgesTooClose: Check = {
  id: 'badges-too-close',
  layer: 3,
  level: 'recommend',
  weight: 2,
  description: `丸数字の中心どうしが ${MIN_BADGE_DISTANCE}px 未満`,
  run({ layout }) {
    const drafts: Draft[] = []
    const { badges } = layout
    for (let i = 0; i < badges.length; i++) {
      for (let j = i + 1; j < badges.length; j++) {
        const a = badges[i]
        const b = badges[j]
        const distance = Math.hypot(
          a.left + a.size / 2 - (b.left + b.size / 2),
          a.top + a.size / 2 - (b.top + b.size / 2)
        )
        if (distance < MIN_BADGE_DISTANCE) {
          drafts.push({
            label: a.label,
            message: `丸数字 ${a.label} と ${b.label} が近すぎます（中心の距離 ${Math.round(distance)}px）`
          })
        }
      }
    }
    return drafts
  }
}

export const tooManyAnnotations: Check = {
  id: 'too-many-annotations',
  layer: 3,
  level: 'recommend',
  weight: 2,
  description: `1 枚の注釈が ${MAX_ANNOTATIONS} 個以上`,
  run: ({ items }) =>
    items.length >= MAX_ANNOTATIONS
      ? [
          {
            message: `注釈が ${items.length} 個あります（${MAX_ANNOTATIONS} 個以上）。分けるか減らすと読みやすくなります`
          }
        ]
      : []
}

export const lowContrast: Check = {
  id: 'low-contrast',
  layer: 3,
  level: 'recommend',
  weight: 3,
  description: '対象の背景色か文字色が赤系で、赤枠が見分けにくい',
  run: ({ targets }) =>
    targets
      .filter((t) => isRedLike(t.backgroundColor) || isRedLike(t.textColor))
      .map((t) => ({
        label: t.label,
        message: `番号 ${t.label} の対象は背景色か文字色が赤系で、赤枠が見分けにくいかもしれません`
      }))
}

export const appearanceChecks: Check[] = [badgesTooClose, tooManyAnnotations, lowContrast]

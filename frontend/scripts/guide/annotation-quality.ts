/**
 * 注釈（赤枠と丸数字）の見た目の品質を調べる純粋関数。撮影は止めず、警告として返す。
 * 重なりなどの致命的な問題は layoutAnnotations がエラーにするので、ここでは扱わない。
 *
 * - outside: 赤枠（白い縁取りを含む）や丸数字が画面の外にはみ出す
 * - badge-covers-text: 丸数字が画面の文字にかかる（2px 以上の重なり）
 * - frame-covers-text: 赤枠の線（白い縁取りを含む）が画面の文字にかかる
 */
import type { AnnotationLayout } from './annotation-layout'
import { OUTLINE, textOverlapArea } from './annotation-layout'

/** 画面に見えている文字の矩形（ビューポート座標） */
export interface TextBox {
  text: string
  left: number
  top: number
  right: number
  bottom: number
}

export type AnnotationWarning =
  | { kind: 'outside'; label: number; message: string }
  | { kind: 'badge-covers-text'; label: number; text: string; message: string }
  | { kind: 'frame-covers-text'; label: number; text: string; message: string }
  | { kind: 'adjust-stale' | 'adjust-unneeded'; label: number; message: string }

/** 赤枠の線の太さ（枠の内側に描く） */
const BORDER = 3
const TEXT_MAX_CHARS = 20

function shorten(value: string) {
  const chars = Array.from(value.trim())
  return chars.length > TEXT_MAX_CHARS
    ? `${chars.slice(0, TEXT_MAX_CHARS).join('')}…`
    : chars.join('')
}

export function checkAnnotationQuality(
  layout: AnnotationLayout,
  viewport: { width: number; height: number },
  texts: TextBox[]
): AnnotationWarning[] {
  const warnings: AnnotationWarning[] = []

  layout.frames.forEach((frame, index) => {
    const badge = layout.badges[index]

    const outer = {
      left: frame.left - OUTLINE,
      top: frame.top - OUTLINE,
      right: frame.left + frame.width + OUTLINE,
      bottom: frame.top + frame.height + OUTLINE
    }
    const badgeRight = badge.left + badge.size
    const badgeBottom = badge.top + badge.size
    if (
      outer.left < 0 ||
      outer.top < 0 ||
      outer.right > viewport.width ||
      outer.bottom > viewport.height ||
      badge.left < 0 ||
      badge.top < 0 ||
      badgeRight > viewport.width ||
      badgeBottom > viewport.height
    ) {
      warnings.push({
        kind: 'outside',
        label: frame.label,
        message: `番号 ${frame.label} の赤枠か丸数字が画面の外にはみ出しています`
      })
    }

    for (const t of texts) {
      if (
        textOverlapArea(
          { left: badge.left, top: badge.top, right: badgeRight, bottom: badgeBottom },
          t
        ) > 0
      ) {
        const short = shorten(t.text)
        warnings.push({
          kind: 'badge-covers-text',
          label: frame.label,
          text: short,
          message: `丸数字 ${frame.label} が文字「${short}」にかかっています`
        })
        break
      }
    }

    // 枠の線（外側の縁取り 2px から内側の線 3px まで）の 4 辺の帯
    const inner = {
      left: frame.left + BORDER,
      top: frame.top + BORDER,
      right: frame.left + frame.width - BORDER,
      bottom: frame.top + frame.height - BORDER
    }
    const strips = [
      { left: outer.left, top: outer.top, right: outer.right, bottom: inner.top },
      { left: outer.left, top: inner.bottom, right: outer.right, bottom: outer.bottom },
      { left: outer.left, top: outer.top, right: inner.left, bottom: outer.bottom },
      { left: inner.right, top: outer.top, right: outer.right, bottom: outer.bottom }
    ]
    const covered = texts.find((t) => strips.some((strip) => textOverlapArea(strip, t) > 0))
    if (covered) {
      const short = shorten(covered.text)
      warnings.push({
        kind: 'frame-covers-text',
        label: frame.label,
        text: short,
        message: `番号 ${frame.label} の赤枠が文字「${short}」にかかっています`
      })
    }
  })

  return warnings
}

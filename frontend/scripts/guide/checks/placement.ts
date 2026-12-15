/**
 * 層 1: 配置。赤枠と丸数字が、画面の外・画面の文字にかからないか、手動調整が古くなっていないか。
 * 重なりなどの致命的な問題は layoutAnnotations がエラー（例外）にするので、ここでは扱わない
 */
import { OUTLINE, textOverlapArea } from '../annotation-layout'
import type { Check, Draft } from './types'

/** 赤枠の線の太さ（枠の内側に描く） */
const BORDER = 3
const TEXT_MAX_CHARS = 20

function shorten(value: string) {
  const chars = Array.from(value.trim())
  return chars.length > TEXT_MAX_CHARS
    ? `${chars.slice(0, TEXT_MAX_CHARS).join('')}…`
    : chars.join('')
}

export const outside: Check = {
  id: 'outside',
  layer: 1,
  level: 'warning',
  weight: 5,
  description: '赤枠（白い縁取りを含む）や丸数字が画面の外にはみ出す',
  run({ layout, viewport }) {
    const drafts: Draft[] = []
    layout.frames.forEach((frame, index) => {
      const badge = layout.badges[index]
      if (
        frame.left - OUTLINE < 0 ||
        frame.top - OUTLINE < 0 ||
        frame.left + frame.width + OUTLINE > viewport.width ||
        frame.top + frame.height + OUTLINE > viewport.height ||
        badge.left < 0 ||
        badge.top < 0 ||
        badge.left + badge.size > viewport.width ||
        badge.top + badge.size > viewport.height
      ) {
        drafts.push({
          label: frame.label,
          message: `番号 ${frame.label} の赤枠か丸数字が画面の外にはみ出しています`
        })
      }
    })
    return drafts
  }
}

export const badgeCoversText: Check = {
  id: 'badge-covers-text',
  layer: 1,
  level: 'warning',
  weight: 6,
  description: '丸数字が画面の文字にかかる（2px 以上の重なり）',
  run({ layout, texts }) {
    const drafts: Draft[] = []
    layout.badges.forEach((badge) => {
      const rect = {
        left: badge.left,
        top: badge.top,
        right: badge.left + badge.size,
        bottom: badge.top + badge.size
      }
      const covered = texts.find((t) => textOverlapArea(rect, t) > 0)
      if (covered) {
        drafts.push({
          label: badge.label,
          message: `丸数字 ${badge.label} が文字「${shorten(covered.text)}」にかかっています`
        })
      }
    })
    return drafts
  }
}

export const frameCoversText: Check = {
  id: 'frame-covers-text',
  layer: 1,
  level: 'warning',
  weight: 6,
  description: '赤枠の線（白い縁取りを含む）が画面の文字にかかる',
  run({ layout, texts }) {
    const drafts: Draft[] = []
    for (const frame of layout.frames) {
      const outer = {
        left: frame.left - OUTLINE,
        top: frame.top - OUTLINE,
        right: frame.left + frame.width + OUTLINE,
        bottom: frame.top + frame.height + OUTLINE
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
        drafts.push({
          label: frame.label,
          message: `番号 ${frame.label} の赤枠が文字「${shorten(covered.text)}」にかかっています`
        })
      }
    }
    return drafts
  }
}

export const adjustStale: Check = {
  id: 'adjust-stale',
  layer: 1,
  level: 'warning',
  weight: 4,
  description: '手動調整（adjust）を入れたときから、対象の要素の大きさが変わった',
  run: ({ adjust }) => adjust.stale.map(({ label, message }) => ({ label, message }))
}

export const adjustUnneeded: Check = {
  id: 'adjust-unneeded',
  layer: 1,
  level: 'warning',
  weight: 2,
  description: '手動調整（adjust）がなくても同じ配置になる',
  run: ({ adjust }) =>
    adjust.unneeded.map((label) => ({
      label,
      message: `番号 ${label} の adjust は不要です（自動の配置と同じ結果になります）。消してください`
    }))
}

export const placementChecks: Check[] = [
  outside,
  badgeCoversText,
  frameCoversText,
  adjustStale,
  adjustUnneeded
]

/**
 * 層 2: 対象。注釈の対象が、意図した要素で、見えているか。
 * 撮影のとき（highlight.ts）に測った TargetMeasure だけを読む
 */
import type { Check, Draft } from './types'

/** 対象の幅か高さがこれ未満だと、赤枠と丸数字が対象に比べて大きすぎる */
export const MIN_TARGET_SIZE = 12

export const targetMismatch: Check = {
  id: 'target-mismatch',
  layer: 2,
  level: 'warning',
  weight: 9,
  description:
    '内容定義の expect が、対象のアクセシブル名に含まれない（意図と違う要素を指している）',
  run({ targets }) {
    const drafts: Draft[] = []
    for (const t of targets) {
      if (!t.expect) continue
      if (t.name.trim() === '') {
        drafts.push({
          label: t.label,
          message: `番号 ${t.label} の対象に名前がありません（「${t.expect}」を含むはずです）`
        })
      } else if (!t.name.includes(t.expect)) {
        drafts.push({
          label: t.label,
          message: `番号 ${t.label} の対象の名前「${t.name}」に「${t.expect}」が含まれていません（意図と違う要素かもしれません）`
        })
      }
    }
    return drafts
  }
}

export const targetOccluded: Check = {
  id: 'target-occluded',
  layer: 2,
  level: 'warning',
  weight: 8,
  description: '対象の中心が、別の要素（ダイアログなど）に隠れている',
  run: ({ targets }) =>
    targets
      .filter((t) => !t.centerInside)
      .map((t) => ({
        label: t.label,
        message: `番号 ${t.label} の対象の中心が別の要素（${t.coveredBy ?? '不明'}）に隠れています`
      }))
}

export const targetTooSmall: Check = {
  id: 'target-too-small',
  layer: 2,
  level: 'recommend',
  weight: 3,
  description: `対象の幅か高さが ${MIN_TARGET_SIZE}px 未満`,
  run: ({ targets }) =>
    targets
      .filter((t) => t.width < MIN_TARGET_SIZE || t.height < MIN_TARGET_SIZE)
      .map((t) => ({
        label: t.label,
        message: `番号 ${t.label} の対象が小さすぎます（${Math.round(t.width)}×${Math.round(t.height)}px）`
      }))
}

export const targetChecks: Check[] = [targetMismatch, targetOccluded, targetTooSmall]

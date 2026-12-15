/**
 * 注釈の手動調整（内容定義の adjust）の記録と、見直しの知らせ。
 *
 * - 調整を入れたときの対象の要素の大きさを、撮影が自動で記録する（annotation-adjust.lock.json）
 * - 後で要素の大きさが ADJUST_SIZE_TOLERANCE を超えて変わったら、調整は当てたまま見直しを促す
 * - 調整がなくても同じ配置になるなら、調整は不要と知らせる
 * どれも 1 回の撮影で 1 回だけ判定し、撮り直しや配置のやり直しはしない
 */
import type { GuideAnnotationAdjust } from '../../src/guide/types'
import { layoutAnnotations, type AnnotationItem, type Rect } from './annotation-layout'

export interface AdjustRecord {
  adjust: GuideAnnotationAdjust
  /** 調整を入れたときの対象の要素の大きさ（px） */
  width: number
  height: number
}

/** 画像の id → 番号 → 記録 */
export type AdjustLock = Record<string, Record<string, AdjustRecord>>

/** これを超えて要素の大きさが変わったら、調整の見直しを促す */
export const ADJUST_SIZE_TOLERANCE = 8

const sameAdjust = (a: GuideAnnotationAdjust, b: GuideAnnotationAdjust) =>
  JSON.stringify(a) === JSON.stringify(b)

export function reconcileAdjust(
  prev: AdjustRecord | undefined,
  adjust: GuideAnnotationAdjust,
  size: { width: number; height: number },
  where: { shotId: string; label: number },
  accept: boolean
): { record: AdjustRecord; warning?: string } {
  const width = Math.round(size.width)
  const height = Math.round(size.height)
  if (!prev || accept || !sameAdjust(prev.adjust, adjust)) {
    return { record: { adjust, width, height } }
  }
  const changed =
    Math.abs(prev.width - width) > ADJUST_SIZE_TOLERANCE ||
    Math.abs(prev.height - height) > ADJUST_SIZE_TOLERANCE
  if (!changed) return { record: prev }
  return {
    record: prev,
    warning: `番号 ${where.label} の adjust は、要素の大きさが ${prev.width}×${prev.height} のときに入れたものです（今は ${width}×${height}）。見直して問題なければ --only ${where.shotId} --accept で記録し直してください`
  }
}

/** index 番目の注釈の調整を外しても、その注釈の枠と丸数字が同じ位置になるか */
export function adjustUnneeded(
  items: AnnotationItem[],
  viewport: { width: number; height: number },
  texts: Rect[],
  index: number
): boolean {
  const withAdjust = layoutAnnotations(items, viewport, texts)
  const without = items.map((item, i) => (i === index ? { ...item, adjust: undefined } : item))
  let auto
  try {
    auto = layoutAnnotations(without, viewport, texts)
  } catch {
    // 調整がないと置けないなら、調整は必要
    return false
  }
  return (
    JSON.stringify(auto.frames[index]) === JSON.stringify(withAdjust.frames[index]) &&
    JSON.stringify(auto.badges[index]) === JSON.stringify(withAdjust.badges[index])
  )
}

/**
 * 注釈（赤枠と丸数字）の配置を決める純粋関数。座標はすべてビューポート座標。
 *
 * - 枠: 要素の外側に既定 4px の余白を取る。隣の注釈の枠の外側（白い縁取り 2px を含む）と
 *   2px 以上離すため、近い側の余白だけを詰める。盤のマスのように間がほとんどない場合は、
 *   枠を要素の内側へ下げる（余白は -5px まで）。要素どうしが重なっているときはエラー。
 * - 手動調整（adjust）: pad は自動で決めた余白を、書いた辺だけ上書きする。badge は丸数字の置き場所を
 *   名前で固定する。どちらも、ほかの枠と 2px 以上離れ、丸数字がほかの枠と重ならないことを確かめ、
 *   守れなければエラー（置ける場所の名前を添える）。
 * - 丸数字: 26px の円。枠の角（左上 → 右上 → 左下 → 右下）と辺の中央（上 → 下 → 左 → 右）を
 *   候補にし、画面の中に収まり、ほかの枠・置いた丸数字と重ならない場所から選ぶ。なければエラー。
 *   文字の位置を渡すと、そのうち文字との重なりがいちばん小さい場所（同じならこの順で先の場所）を選ぶ。
 */

import {
  GUIDE_BADGE_POSITIONS,
  type GuideAnnotationAdjust,
  type GuideBadgePosition
} from '../../src/guide/types'

export interface AnnotationItem {
  x: number
  y: number
  width: number
  height: number
  /** 丸数字に表示する番号 */
  label: number
  /** 手動調整（内容定義の adjust） */
  adjust?: GuideAnnotationAdjust
}

export interface AnnotationFrame {
  label: number
  left: number
  top: number
  width: number
  height: number
}

export interface AnnotationBadge {
  label: number
  left: number
  top: number
  size: number
}

export interface AnnotationLayout {
  frames: AnnotationFrame[]
  badges: AnnotationBadge[]
}

export const DEFAULT_PAD = 4
export const BADGE_SIZE = 26
/** 枠の外側に出る白い縁取りの太さ */
export const OUTLINE = 2
/** 枠の外側どうしの最小の間隔 */
const MIN_GAP = 2
/** 余白の下限。負の値は、枠を要素の内側へ下げることを表す（枠 3px と縁取り 2px が要素に収まる） */
export const MIN_PAD = -5
/** 丸数字を画面の端から離す距離 */
const SCREEN_MARGIN = 2

interface Pads {
  top: number
  right: number
  bottom: number
  left: number
}

export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

/** これ未満の重なり（縦か横）は、縁に触れているだけとみなす */
export const TEXT_OVERLAP_MIN = 2

/** 2 つの矩形が縦横とも TEXT_OVERLAP_MIN 以上重なるときの重なりの面積。それ以外は 0 */
export function textOverlapArea(a: Rect, b: Rect): number {
  const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
  return x >= TEXT_OVERLAP_MIN && y >= TEXT_OVERLAP_MIN ? x * y : 0
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

export function layoutAnnotations(
  items: AnnotationItem[],
  viewport: { width: number; height: number },
  /** 画面に見えている文字の矩形。丸数字はなるべくこれにかからない場所に置く */
  texts: Rect[] = []
): AnnotationLayout {
  const pads: Pads[] = items.map(() => ({
    top: DEFAULT_PAD,
    right: DEFAULT_PAD,
    bottom: DEFAULT_PAD,
    left: DEFAULT_PAD
  }))
  // 両側の枠と縁取りが占める分に、最小の間隔を足したもの
  const fixed = OUTLINE * 2 + MIN_GAP

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]
      const b = items[j]
      const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width))
      const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height))
      const gap = Math.max(gapX, gapY)
      if (gap < fixed + MIN_PAD * 2) {
        const reason = gapX < 0 && gapY < 0 ? '重なっています' : '近すぎて枠が重なります'
        throw new Error(
          `番号 ${a.label} と番号 ${b.label} の対象要素が${reason}（間隔 ${Math.round(gap)}px、枠を内側に下げても 2px 以上離せません）`
        )
      }
      const horizontal = gapX >= gapY
      const [first, second, firstKey, secondKey] = horizontal
        ? a.x + a.width <= b.x
          ? ([pads[i], pads[j], 'right', 'left'] as const)
          : ([pads[j], pads[i], 'right', 'left'] as const)
        : a.y + a.height <= b.y
          ? ([pads[i], pads[j], 'bottom', 'top'] as const)
          : ([pads[j], pads[i], 'bottom', 'top'] as const)
      const budget = gap - fixed
      if (first[firstKey] + second[secondKey] > budget) {
        const firstPad = Math.min(first[firstKey], Math.floor(budget / 2))
        first[firstKey] = Math.max(MIN_PAD, firstPad)
        second[secondKey] = Math.max(MIN_PAD, Math.min(second[secondKey], budget - firstPad))
      }
    }
  }

  // 手動調整の余白を、書いた辺だけ上書きする
  items.forEach((item, index) => {
    Object.assign(pads[index], item.adjust?.pad ?? {})
  })

  const frames: AnnotationFrame[] = items.map((item, index) => ({
    label: item.label,
    left: item.x - pads[index].left,
    top: item.y - pads[index].top,
    width: item.width + pads[index].left + pads[index].right,
    height: item.height + pads[index].top + pads[index].bottom
  }))
  const outers: Rect[] = frames.map((f) => ({
    left: f.left - OUTLINE,
    top: f.top - OUTLINE,
    right: f.left + f.width + OUTLINE,
    bottom: f.top + f.height + OUTLINE
  }))

  // 手動調整の余白で、枠の外側どうしが MIN_GAP 未満にならないか確かめる
  items.forEach((item, i) => {
    if (!item.adjust?.pad) return
    outers.forEach((other, j) => {
      if (i === j) return
      const a = outers[i]
      const gap = Math.max(
        other.left - a.right,
        a.left - other.right,
        other.top - a.bottom,
        a.top - other.bottom
      )
      if (gap < MIN_GAP) {
        throw new Error(
          `番号 ${item.label} の adjust.pad で、番号 ${items[j].label} の枠との間が 2px 未満になります（${Math.round(gap)}px）。余白を小さくしてください`
        )
      }
    })
  })

  const badges: AnnotationBadge[] = []
  const placed: Rect[] = []
  const half = BADGE_SIZE / 2
  frames.forEach((frame, index) => {
    const fixed = items[index].adjust?.badge
    const all = badgeCandidates(frame)
    const free: GuideBadgePosition[] = []
    let best: { rect: Rect; cover: number } | null = null
    for (const { name, x: cx, y: cy } of all) {
      // 画面の端の要素でも丸数字が切れないように、位置を画面内に収める
      const left = Math.min(
        Math.max(SCREEN_MARGIN, cx - half),
        viewport.width - SCREEN_MARGIN - BADGE_SIZE
      )
      const top = Math.min(
        Math.max(SCREEN_MARGIN, cy - half),
        viewport.height - SCREEN_MARGIN - BADGE_SIZE
      )
      const rect: Rect = { left, top, right: left + BADGE_SIZE, bottom: top + BADGE_SIZE }
      const blocked =
        outers.some((outer, other) => other !== index && overlaps(rect, outer)) ||
        placed.some((p) => overlaps(rect, p))
      if (blocked) continue
      free.push(name)
      if (fixed && name !== fixed) continue
      const cover = texts.reduce((sum, t) => sum + textOverlapArea(rect, t), 0)
      if (best === null || cover < best.cover) best = { rect, cover }
      if (cover === 0 && !fixed) break
    }
    if (fixed && !best) {
      throw new Error(
        `番号 ${frame.label} の adjust.badge '${fixed}' はほかの枠か丸数字にかかります。置ける位置: ${free.length > 0 ? free.map((n) => `'${n}'`).join(', ') : 'なし'}`
      )
    }
    if (best) {
      badges.push({
        label: frame.label,
        left: best.rect.left,
        top: best.rect.top,
        size: BADGE_SIZE
      })
      placed.push(best.rect)
      return
    }
    throw new Error(
      `番号 ${frame.label} の丸数字を置ける場所がありません（枠の四隅と辺の中央がすべて、ほかの枠・丸数字と重なります）`
    )
  })

  return { frames, badges }
}

/** 丸数字の置き場所の候補（中心の座標）。自動ではこの順に試す */
export function badgeCandidates(
  frame: AnnotationFrame
): { name: GuideBadgePosition; x: number; y: number }[] {
  const right = frame.left + frame.width
  const bottom = frame.top + frame.height
  const centerX = frame.left + frame.width / 2
  const centerY = frame.top + frame.height / 2
  const points: Record<GuideBadgePosition, [number, number]> = {
    'top-left': [frame.left, frame.top],
    'top-right': [right, frame.top],
    'bottom-left': [frame.left, bottom],
    'bottom-right': [right, bottom],
    top: [centerX, frame.top],
    bottom: [centerX, bottom],
    left: [frame.left, centerY],
    right: [right, centerY]
  }
  return GUIDE_BADGE_POSITIONS.map((name) => ({ name, x: points[name][0], y: points[name][1] }))
}

/**
 * スクロールする欄などで下が切れた要素の矩形を、最後まで見えている行（子要素）の下端にそろえる。
 * 赤枠の下の線が、途中で切れた行の文字を横切らないようにするため。1 回の計算だけで、撮り直しはしない
 */
export function snapToWholeRows<T extends { x: number; y: number; width: number; height: number }>(
  box: T,
  bottomClipped: boolean,
  rows: { top: number; bottom: number }[]
): T {
  if (!bottomClipped) return box
  const bottom = box.y + box.height
  const whole = rows.filter((row) => row.top >= box.y && row.bottom <= bottom)
  if (whole.length === 0) return box
  const last = Math.max(...whole.map((row) => row.bottom))
  return { ...box, height: last - box.y }
}

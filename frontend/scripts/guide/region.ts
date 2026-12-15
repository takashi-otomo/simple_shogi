/**
 * 画像のどの範囲が変わったかを、粗い升目で表す（層 4 の指摘を束ねるため）。
 * 画面の実装を変えると、多くの画像が同じ範囲だけ変わる。同じ範囲の変化は代表 1 枚を見れば足りる
 */

/** 升目の数（横・縦）。1440×900 なら 1 升 120×112.5 px */
export const REGION_COLS = 12
export const REGION_ROWS = 8
/** 1 升の中でこの数以下の画素しか変わっていなければ、描画の揺れとみなす */
export const CELL_MIN_PIXELS = 20

export interface ChangedRegion {
  /** 変わった升目の組を表す印（同じ升目の組なら同じ印） */
  key: string
  /** 変わった升目に外接する範囲（px） */
  text: string
}

/** 升目ごとの「違う画素の数」（行ごと、左上から）から、変わった範囲を作る。変わっていなければ null */
export function regionFromCellCounts(
  counts: readonly number[],
  viewport: { width: number; height: number }
): ChangedRegion | null {
  const changed = counts.map((n) => n > CELL_MIN_PIXELS)
  if (!changed.some(Boolean)) return null
  let bits = ''
  let minCol = REGION_COLS
  let maxCol = -1
  let minRow = REGION_ROWS
  let maxRow = -1
  changed.forEach((on, i) => {
    bits += on ? '1' : '0'
    if (!on) return
    const col = i % REGION_COLS
    const row = Math.floor(i / REGION_COLS)
    minCol = Math.min(minCol, col)
    maxCol = Math.max(maxCol, col)
    minRow = Math.min(minRow, row)
    maxRow = Math.max(maxRow, row)
  })
  let key = ''
  for (let i = 0; i < bits.length; i += 4)
    key += parseInt(bits.slice(i, i + 4).padEnd(4, '0'), 2).toString(16)
  const cellW = viewport.width / REGION_COLS
  const cellH = viewport.height / REGION_ROWS
  const px = (v: number) => Math.round(v)
  return {
    key,
    text: `x ${px(minCol * cellW)}〜${px((maxCol + 1) * cellW)}・y ${px(minRow * cellH)}〜${px((maxRow + 1) * cellH)}`
  }
}

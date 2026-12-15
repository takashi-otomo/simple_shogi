import { describe, expect, it } from 'vitest'
import { REGION_COLS, REGION_ROWS, regionFromCellCounts } from './region'

const viewport = { width: 1440, height: 900 }
const counts = (changed: [number, number, number][]) => {
  const cells = new Array<number>(REGION_COLS * REGION_ROWS).fill(0)
  for (const [col, row, n] of changed) cells[row * REGION_COLS + col] = n
  return cells
}

describe('regionFromCellCounts', () => {
  it('変わった升目が無ければ null', () => {
    expect(regionFromCellCounts(counts([]), viewport)).toBeNull()
  })

  it('少しの画素（描画の揺れ）しか変わっていない升目は数えない', () => {
    expect(regionFromCellCounts(counts([[3, 3, 5]]), viewport)).toBeNull()
  })

  it('変わった升目の組で印を作り、外接する範囲を px で説明する', () => {
    const region = regionFromCellCounts(
      counts([
        [0, 0, 500],
        [1, 1, 800]
      ]),
      viewport
    )
    expect(region?.key).toMatch(/^[0-9a-f]+$/)
    expect(region?.text).toBe('x 0〜240・y 0〜225')
  })

  it('同じ升目が変われば、変わった画素の数が違っても同じ印になる', () => {
    const a = regionFromCellCounts(
      counts([
        [2, 1, 100],
        [2, 2, 900]
      ]),
      viewport
    )
    const b = regionFromCellCounts(
      counts([
        [2, 1, 4000],
        [2, 2, 60]
      ]),
      viewport
    )
    const c = regionFromCellCounts(
      counts([
        [2, 1, 100],
        [3, 2, 900]
      ]),
      viewport
    )
    expect(a?.key).toBe(b?.key)
    expect(a?.key).not.toBe(c?.key)
  })
})

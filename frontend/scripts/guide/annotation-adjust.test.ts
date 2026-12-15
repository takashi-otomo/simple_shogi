import { describe, expect, it } from 'vitest'
import { adjustUnneeded, reconcileAdjust, type AdjustRecord } from './annotation-adjust'

const viewport = { width: 1440, height: 900 }

describe('reconcileAdjust', () => {
  const adjust = { badge: 'bottom-right' as const }
  const size = { width: 120, height: 40 }
  const message = { shotId: 'resign-buttons', label: 2 }

  it('はじめて入れた調整は、そのときの要素の大きさを記録する（警告なし）', () => {
    expect(reconcileAdjust(undefined, adjust, size, message, false)).toEqual({
      record: { adjust, width: 120, height: 40 }
    })
  })

  it('調整を書き換えたら、記録し直す（警告なし）', () => {
    const prev: AdjustRecord = { adjust: { badge: 'top' }, width: 80, height: 20 }
    expect(reconcileAdjust(prev, adjust, size, message, false)).toEqual({
      record: { adjust, width: 120, height: 40 }
    })
  })

  it('要素の大きさの変化が 8px 以内なら、記録はそのままで警告なし', () => {
    const prev: AdjustRecord = { adjust, width: 112, height: 48 }
    expect(reconcileAdjust(prev, adjust, size, message, false)).toEqual({ record: prev })
  })

  it('要素の大きさが 8px を超えて変わったら、記録はそのまま、調整は当てたまま、見直しを促す', () => {
    const prev: AdjustRecord = { adjust, width: 100, height: 40 }
    const result = reconcileAdjust(prev, adjust, size, message, false)
    expect(result.record).toBe(prev)
    expect(result.warning).toBe(
      '番号 2 の adjust は、要素の大きさが 100×40 のときに入れたものです（今は 120×40）。見直して問題なければ --only resign-buttons --accept で記録し直してください'
    )
  })

  it('--accept なら、今の大きさで記録し直す（警告なし）', () => {
    const prev: AdjustRecord = { adjust, width: 100, height: 40 }
    expect(reconcileAdjust(prev, adjust, size, message, true)).toEqual({
      record: { adjust, width: 120, height: 40 }
    })
  })
})

describe('adjustUnneeded', () => {
  it('調整がなくても同じ配置になるなら true', () => {
    // 自動でも左上に置かれ、余白も 4px
    const items = [
      { x: 400, y: 300, width: 120, height: 40, label: 1, adjust: { badge: 'top-left' as const } }
    ]
    expect(adjustUnneeded(items, viewport, [], 0)).toBe(true)
  })

  it('調整で配置が変わるなら false', () => {
    const items = [
      { x: 400, y: 300, width: 120, height: 40, label: 1, adjust: { pad: { left: 10 } } }
    ]
    expect(adjustUnneeded(items, viewport, [], 0)).toBe(false)
  })
})

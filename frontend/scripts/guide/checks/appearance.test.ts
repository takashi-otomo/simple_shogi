import { describe, expect, it } from 'vitest'
import { runChecks } from './index'
import { isRedLike, parseColor } from './appearance'
import { box, makeContext, target } from './fixtures'

const only = (context: ReturnType<typeof makeContext>, id: string) =>
  runChecks(context).filter((f) => f.check === id)

describe('層 3: 見た目', () => {
  it('badges-too-close: 丸数字の中心どうしが 40px 未満なら推奨に出す', () => {
    const badge = (label: number, left: number) => ({ label, left, top: 300, size: 26 })
    const frame = (label: number, left: number) => ({
      label,
      left,
      top: 300,
      width: 100,
      height: 40
    })
    const layoutOf = (gap: number) => ({
      frames: [frame(1, 100), frame(2, 100 + gap)],
      badges: [badge(1, 100), badge(2, 100 + gap)]
    })
    const items = [box(100, 300, 100, 40, 1), box(300, 300, 100, 40, 2)]
    expect(only(makeContext(items, { layout: layoutOf(39) }), 'badges-too-close')).toEqual([
      expect.objectContaining({ check: 'badges-too-close', level: 'recommend' })
    ])
    expect(only(makeContext(items, { layout: layoutOf(40) }), 'badges-too-close')).toEqual([])
  })

  it('too-many-annotations: 1 枚に 6 個以上なら推奨に出す', () => {
    const many = (n: number) =>
      makeContext(Array.from({ length: n }, (_, i) => box(50 + i * 200, 300, 120, 40, i + 1)))
    expect(only(many(5), 'too-many-annotations')).toEqual([])
    expect(only(many(6), 'too-many-annotations')).toEqual([
      expect.objectContaining({ check: 'too-many-annotations', level: 'recommend' })
    ])
  })

  it('low-contrast: 背景色か文字色が赤系なら推奨に出す', () => {
    const red = makeContext([box(400, 300, 120, 40, 1)], {
      targets: [target(1, { backgroundColor: 'rgb(239, 68, 68)' })]
    })
    expect(only(red, 'low-contrast')).toEqual([
      expect.objectContaining({ check: 'low-contrast', level: 'recommend', label: 1 })
    ])
    const redText = makeContext([box(400, 300, 120, 40, 1)], {
      targets: [target(1, { textColor: 'rgb(220, 38, 38)' })]
    })
    expect(only(redText, 'low-contrast')).toHaveLength(1)
    expect(only(makeContext([box(400, 300, 120, 40, 1)]), 'low-contrast')).toEqual([])
  })

  it('色の解析: rgb と rgba を読み、赤系を判定する', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 })
    expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 })
    expect(parseColor('transparent')).toBeNull()
    expect(isRedLike('rgb(239, 68, 68)')).toBe(true)
    expect(isRedLike('rgb(255, 255, 255)')).toBe(false)
    expect(isRedLike('rgb(37, 99, 235)')).toBe(false)
    expect(isRedLike('rgb(17, 24, 39)')).toBe(false)
  })
})

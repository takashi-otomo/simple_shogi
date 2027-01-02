import { describe, expect, it } from 'vitest'
import { bustView, NARU_FRAMING, standView, type Layout } from './views'

/** 幅 300・高さ 420 の描く所の左下に、88 × 84 の枠がある */
const layout: Layout = { width: 300, height: 420, box: { x: 24, y: 336, width: 88, height: 84 } }

/** 画角 view のとき、絵の点 (x, y) が出る位置（CSS の px） */
const place = ([left, top, width, height]: readonly number[], x: number, y: number) => [
  ((x - left) / width) * layout.width,
  ((y - top) / height) * layout.height
]

describe('bustView', () => {
  it('顔が、小さな枠の中に入る', () => {
    const [x, y] = place(bustView(layout, NARU_FRAMING), 766, 252)
    expect(x).toBeCloseTo(24 + 44)
    expect(y).toBeGreaterThan(336 + 20)
    expect(y).toBeLessThan(336 + 64)
  })

  it('描く所と同じ縦横の比にする（絵がゆがまない）', () => {
    const [, , width, height] = bustView(layout, NARU_FRAMING)
    expect(width / height).toBeCloseTo(300 / 420)
  })
})

describe('standView', () => {
  it('足もとを描く所の下の端に置き、体の中心を枠の中心にそろえる', () => {
    const [x, y] = place(standView(layout, NARU_FRAMING), 766, NARU_FRAMING.feet)
    expect(x).toBeCloseTo(24 + 44)
    expect(y).toBeCloseTo(420)
  })

  it('跳んでも（172）、頭の先（40）が切れない', () => {
    expect(place(standView(layout, NARU_FRAMING), 766, 40 - 172)[1]).toBeGreaterThanOrEqual(0)
  })
})

import { describe, expect, it } from 'vitest'
import { hopAt } from './KyokoRig'
import { HANDS, SIZE, VIEW } from './parts'

describe('hopAt', () => {
  it('2 回跳ね、2 回目は低い。跳ねる前と終わったあとは 0', () => {
    const heights = Array.from({ length: 80 }, (_, i) => hopAt(i / 100))
    const first = Math.max(...heights.slice(0, 36))
    const second = Math.max(...heights.slice(36, 62))
    expect(first).toBeGreaterThan(second)
    expect(second).toBeGreaterThan(0)
    expect([hopAt(-1), hopAt(0), hopAt(0.7), hopAt(Infinity)]).toEqual([0, 0, 0, 0])
  })

  it('いちばん高く跳ねても、絵の下の端が見えない', () => {
    const top = Math.max(...Array.from({ length: 80 }, (_, i) => hopAt(i / 100)))
    // 枠は横長なので、上下は少し切れる
    const bottom = VIEW.y + VIEW.size / 2 + (VIEW.size * 426) / 444 / 2
    expect(bottom + top).toBeLessThanOrEqual(SIZE)
  })
})

describe('HANDS', () => {
  it('手は、あごより下に置き、枠の下の端まで続く', () => {
    for (const { y, h } of Object.values(HANDS)) {
      expect(y).toBeGreaterThan(600)
      expect(y + h).toBeGreaterThanOrEqual(SIZE)
    }
  })
})

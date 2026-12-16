import { describe, expect, it } from 'vitest'
import { NOISE_PIXELS } from './compare'

describe('NOISE_PIXELS（描画の揺れとみなす上限）', () => {
  it('記録にある最大の揺れ（「馬」の周りの 50 画素）は揺れとみなし、王→玉の字の変化（188 画素）は変化とみなす', () => {
    expect(NOISE_PIXELS).toBeGreaterThanOrEqual(50)
    expect(NOISE_PIXELS).toBeLessThan(188)
  })
})

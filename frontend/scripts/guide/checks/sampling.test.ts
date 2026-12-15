import { describe, expect, it } from 'vitest'
import { sampleCount, sampleForReview } from './sampling'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `shot-${i}`)

describe('sampleCount', () => {
  it('max(5, 1 割を切り上げ)。画像が少なければ全部', () => {
    expect(sampleCount(0)).toBe(0)
    expect(sampleCount(3)).toBe(3)
    expect(sampleCount(5)).toBe(5)
    expect(sampleCount(17)).toBe(5)
    expect(sampleCount(50)).toBe(5)
    expect(sampleCount(51)).toBe(6)
    expect(sampleCount(100)).toBe(10)
    expect(sampleCount(101)).toBe(11)
  })
})

describe('sampleForReview', () => {
  it('同じ種なら、入力の並びが違っても同じ結果', () => {
    const a = sampleForReview(ids(40), 'abc123')
    const b = sampleForReview([...ids(40)].reverse(), 'abc123')
    expect(a).toEqual(b)
    expect(a).toHaveLength(5)
  })

  it('種が違えば結果が変わる', () => {
    expect(sampleForReview(ids(40), 'seed-a')).not.toEqual(sampleForReview(ids(40), 'seed-b'))
  })

  it('重複なく、元の画像の中から選ぶ。少なければ全部', () => {
    const picked = sampleForReview(ids(40), 'x')
    expect(new Set(picked).size).toBe(picked.length)
    for (const id of picked) expect(ids(40)).toContain(id)
    expect([...sampleForReview(ids(3), 'x')].sort()).toEqual(ids(3))
  })
})

import { describe, expect, it } from 'vitest'
import { blendLips, LIP_LINES, LIPS, type LipWeights } from './lips'

const only = (weights: Partial<LipWeights>): LipWeights => ({
  n: 0,
  a: 0,
  i: 0,
  u: 0,
  e: 0,
  o: 0,
  ...weights
})

describe('blendLips', () => {
  it('閉じた口は、もとの絵と同じ形になる', () => {
    const { width, lines } = blendLips(only({ n: 1 }))
    expect(width).toBe(LIPS.n.w)
    expect(lines.it).toEqual(lines.ib)
  })

  it('途中の形では、口角が左右 1 点ずつにそろう', () => {
    const { lines } = blendLips(only({ n: 0.5, o: 0.5 }))
    for (const end of [0, 8]) {
      const heights = LIP_LINES.map((name) => lines[name][end])
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.01)
    }
  })

  it('大きく開くほど、上下の唇が離れる', () => {
    const gap = (a: number) => {
      const { lines } = blendLips(only({ n: 1 - a, a }))
      return lines.ib[4] - lines.it[4]
    }
    expect(gap(0)).toBeCloseTo(0)
    expect(gap(0.5)).toBeGreaterThan(3)
    expect(gap(1)).toBeGreaterThan(gap(0.5))
  })
})

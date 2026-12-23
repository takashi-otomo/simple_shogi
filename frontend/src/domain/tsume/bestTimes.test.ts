import { describe, expect, it } from 'vitest'
import { addSolvedTime } from './bestTimes'

describe('addSolvedTime', () => {
  it('初めて解いた時間は、最短の記録になる', () => {
    expect(addSolvedTime({}, 'a', { ms: 5000, hints: 2 })).toEqual({
      best: { a: { ms: 5000, hints: 2 } },
      improved: true
    })
  })

  it('短くなったときだけ替え、ほかの問題と元の値は変えない', () => {
    const best = { a: { ms: 5000, hints: 0 }, b: { ms: 100, hints: 0 } }
    expect(addSolvedTime(best, 'a', { ms: 4900, hints: 1 })).toEqual({
      best: { a: { ms: 4900, hints: 1 }, b: { ms: 100, hints: 0 } },
      improved: true
    })
    expect(best.a).toEqual({ ms: 5000, hints: 0 })
  })

  it('同じか長い時間では、ヒントの数が違っても替えない', () => {
    const best = { a: { ms: 5000, hints: 1 } }
    expect(addSolvedTime(best, 'a', { ms: 5000, hints: 0 })).toEqual({ best, improved: false })
    expect(addSolvedTime(best, 'a', { ms: 9000, hints: 0 })).toEqual({ best, improved: false })
  })
})

import { describe, expect, it } from 'vitest'
import { addSolvedTime } from './bestTimes'

describe('addSolvedTime', () => {
  it('初めて解いた時間は、最短の記録になる', () => {
    expect(addSolvedTime({}, 'a', 5000)).toEqual({ best: { a: 5000 }, improved: true })
  })

  it('短くなったときだけ替え、ほかの問題と元の値は変えない', () => {
    const best = { a: 5000, b: 100 }
    expect(addSolvedTime(best, 'a', 4900)).toEqual({ best: { a: 4900, b: 100 }, improved: true })
    expect(best).toEqual({ a: 5000, b: 100 })
  })

  it('同じか長い時間では替えない', () => {
    const best = { a: 5000 }
    expect(addSolvedTime(best, 'a', 5000)).toEqual({ best, improved: false })
    expect(addSolvedTime(best, 'a', 9000)).toEqual({ best, improved: false })
  })
})

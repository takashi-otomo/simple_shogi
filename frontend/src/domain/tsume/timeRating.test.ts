import { describe, expect, it } from 'vitest'
import { rateSolvedTime } from './timeRating'

describe('rateSolvedTime', () => {
  it('目安の半分以内は優秀、目安以内はその次、それより長ければ目安超え', () => {
    // ★3 の目安は 2 分
    expect(rateSolvedTime(3, 60_000)).toBe('excellent')
    expect(rateSolvedTime(3, 60_100)).toBe('within')
    expect(rateSolvedTime(3, 120_000)).toBe('within')
    expect(rateSolvedTime(3, 120_100)).toBe('over')
  })

  it('目安は難易度で変わる', () => {
    expect(rateSolvedTime(1, 60_100)).toBe('over')
    expect(rateSolvedTime(5, 90_000)).toBe('excellent')
  })

  it('画面に出ない 0.1 秒未満の差では、評価を変えない', () => {
    expect(rateSolvedTime(1, 30_099)).toBe('excellent')
  })
})

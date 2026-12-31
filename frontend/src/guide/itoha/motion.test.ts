import { describe, expect, it } from 'vitest'
import { lag, Spring } from './motion'

describe('lag', () => {
  it('tau 秒で、目標までの約 63% を進む', () => {
    expect(lag(0, 1, 0.3, 0.3)).toBeCloseTo(0.632, 2)
  })

  it('コマの長さが違っても、同じ時間で同じ所まで進む', () => {
    let fine = 0
    for (let i = 0; i < 12; i++) fine = lag(fine, 1, 1 / 120, 0.1)
    let coarse = 0
    for (let i = 0; i < 6; i++) coarse = lag(coarse, 1, 1 / 60, 0.1)
    expect(fine).toBeCloseTo(coarse, 6)
  })
})

describe('Spring', () => {
  it('行き過ぎてから戻り、目標で止まる', () => {
    const spring = new Spring(260, 15)
    let highest = 0
    for (let i = 0; i < 180; i++) highest = Math.max(highest, spring.step(1, 1 / 60))
    expect(highest).toBeGreaterThan(1.05)
    expect(spring.x).toBeCloseTo(1, 2)
  })

  it('コマが飛んでも、発散しない', () => {
    const spring = new Spring(260, 15)
    for (let i = 0; i < 100; i++) spring.step(1, 0.05)
    expect(Math.abs(spring.x - 1)).toBeLessThan(0.05)
  })
})

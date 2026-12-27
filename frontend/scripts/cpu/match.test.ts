import { describe, expect, it } from 'vitest'
import { deepThinking } from '../../src/domain/cpu/levels'
import { parseThinking, winRate } from './match'

describe('parseThinking', () => {
  it('調べる局面の数の後に、試す変更を付けられる', () => {
    expect(parseThinking('deep-64000')).toEqual(deepThinking(64_000))
    expect(parseThinking('deep-64000+exchange+history')).toEqual({
      ...deepThinking(64_000),
      trials: ['exchange', 'history']
    })
  })

  it('知らない変更は、測定の前に知らせる', () => {
    expect(() => parseThinking('deep-64000+unknown')).toThrow('知らない変更: unknown')
  })
})

it('全勝でも、勝率の幅が 0 にならない', () => {
  const { rate, range } = winRate({ points: 20, games: 20 })
  expect(rate).toBe(1)
  expect(range.low).toBeLessThan(0.9)
})

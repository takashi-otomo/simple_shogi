import { describe, expect, it } from 'vitest'
import { evaluateCase, evaluateDescending, wilson } from './evaluate'
import type { Expectation, GameOutcome, TestCase } from './types'

const game = (winner: 'a' | 'b' | null, end: GameOutcome['end'] = 'checkmate'): GameOutcome => ({
  winner,
  end,
  plies: 100,
  slowestMs: { a: 10, b: 20 }
})
const games = (wins: number, losses: number) => [
  ...Array.from({ length: wins }, () => game('a')),
  ...Array.from({ length: losses }, () => game('b'))
]
const caseOf = (id: string, expectations: readonly Expectation[] = [], count = 100): TestCase => ({
  id,
  label: id,
  conditions: { a: 2, b: 1 },
  games: count,
  expect: expectations
})
const verdictOf = (outcomes: GameOutcome[], ...expectations: Expectation[]) =>
  evaluateCase(caseOf('x', expectations, outcomes.length), outcomes).verdict

describe('wilson', () => {
  it('全勝でも幅が 0 にならず、0〜1 に収まる', () => {
    const { low, high } = wilson(40, 40)
    expect(low).toBeCloseTo(0.912, 2)
    expect(high).toBe(1)
  })

  it('局数が多いほど幅が狭い', () => {
    const width = (n: number) => wilson(n * 0.7, n).high - wilson(n * 0.7, n).low
    expect(width(400)).toBeLessThan(width(100) / 1.8)
  })
})

describe('evaluateCase', () => {
  const atLeast60: Expectation = { kind: 'rate', min: 0.6 }

  it('誤差の幅がすべて基準の中なら合格、すべて外なら不合格、またがれば判定できない', () => {
    expect(verdictOf(games(80, 20), atLeast60)).toBe('pass')
    expect(verdictOf(games(40, 60), atLeast60)).toBe('fail')
    expect(verdictOf(games(65, 35), atLeast60)).toBe('undecided')
  })

  it('上限と下限の両方を見る', () => {
    const near: Expectation = { kind: 'rate', min: 0.4, max: 0.6 }
    expect(verdictOf(games(200, 200), near)).toBe('pass')
    expect(verdictOf(games(300, 100), near)).toBe('fail')
  })

  it('引き分けは 0.5 勝として数える', () => {
    const { rate } = evaluateCase(caseOf('x'), [game('a'), game(null, 'repetition')])
    expect(rate).toBe(0.75)
  })

  it('同じ出だしの 2 局の結果がそろうほど、独立な局が少ないとみて幅を広げる', () => {
    const width = (outcomes: GameOutcome[]) => {
      const { range } = evaluateCase(caseOf('x'), outcomes)
      return range.high - range.low
    }
    const pairs = (...results: ('a' | 'b')[][]) =>
      Array.from({ length: 25 }, () => results.flat().map((winner) => game(winner))).flat()
    const split = pairs(['a', 'b'], ['b', 'a'])
    const same = pairs(['a', 'a'], ['b', 'b'])
    expect(width(split)).toBeCloseTo(wilson(50, 100).high - wilson(50, 100).low)
    expect(width(same)).toBeCloseTo(wilson(25, 50).high - wilson(25, 50).low, 2)
  })

  it('時間切れは 1 局でもあれば不合格', () => {
    const none: Expectation = { kind: 'noTimeout' }
    expect(verdictOf(games(5, 5), none)).toBe('pass')
    expect(verdictOf([...games(5, 5), game('a', 'timeout')], none)).toBe('fail')
  })

  it('基準がなければ観測。ただし、CPU の失敗はどのケースでも不合格', () => {
    expect(verdictOf(games(5, 5))).toBe('observed')
    expect(verdictOf([...games(5, 5), game(null, 'error')])).toBe('fail')
  })

  it('決めた局数に足りなければ、勝率の基準を満たしていても判定しない', () => {
    expect(evaluateCase(caseOf('x', [atLeast60], 200), games(80, 20)).verdict).toBe('undecided')
  })
})

describe('evaluateDescending', () => {
  const verdict = (...rates: number[]) =>
    evaluateDescending(
      rates.map((rate, i) => evaluateCase(caseOf(String(i)), games(rate, 100 - rate)))
    )

  it('順に下がれば合格、誤差を超えて上がれば不合格、誤差の中で上がれば判定できない', () => {
    expect(verdict(60, 40, 10)).toBe('pass')
    expect(verdict(60, 10, 40)).toBe('fail')
    expect(verdict(60, 40, 42)).toBe('undecided')
  })
})

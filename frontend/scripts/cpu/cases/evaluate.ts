/** 対局の結果に、基準と照らした判定を付ける（副作用なし） */
import type { Expectation, GameEnd, GameOutcome, TestCase, Verdict } from './types'

/** 95% の幅に使う値 */
const Z = 1.96

export interface Range {
  readonly low: number
  readonly high: number
}

/** 勝率の 95% の幅（Wilson の方法）。全勝・全敗や、局数が少ないときも使える */
export function wilson(points: number, games: number): Range {
  if (games === 0) return { low: 0, high: 1 }
  const rate = points / games
  const scale = 1 + Z ** 2 / games
  const center = (rate + Z ** 2 / (2 * games)) / scale
  const half = (Z / scale) * Math.sqrt((rate * (1 - rate)) / games + Z ** 2 / (4 * games ** 2))
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) }
}

export interface CaseResult {
  readonly id: string
  readonly label: string
  readonly verdict: Verdict
  readonly games: number
  /** A の勝率。引き分けは 0.5 勝 */
  readonly rate: number
  readonly range: Range
  readonly ends: Partial<Record<GameEnd, number>>
  readonly averagePlies: number
  readonly slowestMs: Record<'a' | 'b', number>
  readonly errors: readonly string[]
}

const pointOf = ({ winner }: GameOutcome): number =>
  winner === null ? 0.5 : winner === 'a' ? 1 : 0
const sum = (values: readonly number[]): number => values.reduce((total, v) => total + v, 0)

/**
 * 勝率の 95% の幅。同じ出だしの 2 局（1 組）の結果がそろうときは、独立な局数が少ないとみて広げる。
 * 組が少ないと偶然そろうだけのこともあるので、狭めることはしない
 */
export function rangeOf(outcomes: readonly GameOutcome[], isPaired: boolean): Range {
  const games = outcomes.length
  const points = outcomes.map(pointOf)
  const total = sum(points)
  const pairs = Math.floor(games / 2)
  const rate = total / games
  if (!isPaired || pairs < 2 || rate === 0 || rate === 1) return wilson(total, games)
  const means = Array.from({ length: pairs }, (_, i) => (points[i * 2] + points[i * 2 + 1]) / 2)
  const spread = sum(means.map((mean) => (mean - rate) ** 2)) / (pairs - 1)
  const inflation = Math.max(1, (2 * spread) / (rate * (1 - rate)))
  return wilson(total / inflation, games / inflation)
}

function judge(expectation: Expectation, range: Range, timeouts: number, enough: boolean): Verdict {
  if (expectation.kind === 'noTimeout') {
    if (timeouts > 0) return 'fail'
    return enough ? 'pass' : 'undecided'
  }
  const { min = 0, max = 1 } = expectation
  if (range.high < min || range.low > max) return 'fail'
  return enough && range.low >= min && range.high <= max ? 'pass' : 'undecided'
}

export function evaluateCase(test: TestCase, outcomes: readonly GameOutcome[]): CaseResult {
  const games = outcomes.length
  const points = sum(outcomes.map(pointOf))
  const range = rangeOf(outcomes, !test.conditions.handicap)
  const ends: Partial<Record<GameEnd, number>> = {}
  for (const { end } of outcomes) ends[end] = (ends[end] ?? 0) + 1
  const verdicts = test.expect.map((e) => judge(e, range, ends.timeout ?? 0, games >= test.games))
  const verdict: Verdict =
    ends.error || verdicts.includes('fail')
      ? 'fail'
      : verdicts.includes('undecided')
        ? 'undecided'
        : verdicts.length > 0
          ? 'pass'
          : 'observed'
  const slowest = (side: 'a' | 'b') => Math.max(0, ...outcomes.map((o) => o.slowestMs[side]))
  return {
    id: test.id,
    label: test.label,
    verdict,
    games,
    rate: games ? points / games : 0,
    range,
    ends,
    averagePlies: games ? sum(outcomes.map((o) => o.plies)) / games : 0,
    slowestMs: { a: slowest('a'), b: slowest('b') },
    errors: outcomes.flatMap(({ error }) => (error ? [error] : []))
  }
}

/** 並びの順に勝率が下がっているか。どの 2 つを比べても、後ろが誤差を超えて高ければ不合格 */
export function evaluateDescending(results: readonly CaseResult[]): Verdict {
  let verdict: Verdict = 'pass'
  for (const [i, later] of results.entries()) {
    for (const earlier of results.slice(0, i)) {
      if (later.range.low > earlier.range.high) return 'fail'
      if (later.rate > earlier.rate) verdict = 'undecided'
    }
  }
  return verdict
}

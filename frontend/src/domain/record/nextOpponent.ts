/** 次の相手のすすめ。平手の CPU との対局の、同じレベルの連勝と連敗から決める */
import { CPU_LEVELS, type CpuLevel } from '../cpu/levels'
import type { Handicap } from '../shogi/handicap'
import type { GameRecord } from './types'

export type NextOpponent =
  | { readonly kind: 'level'; readonly level: CpuLevel }
  /** CPU が駒を落とす駒落ち */
  | { readonly kind: 'handicap'; readonly handicap: Handicap }

const WINS_TO_STEP_UP = 2
const LOSSES_TO_STEP_DOWN = 3

/** いま終わった対局と同じレベルの平手で、length 局続けて同じ結果か */
function hasStreak(
  records: readonly GameRecord[],
  result: 'win' | 'loss',
  length: number
): boolean {
  const latest = records[0]
  if (!latest?.cpu || latest.handicap) return false
  const { level } = latest.cpu
  const results = records
    .filter((record) => !record.handicap && record.cpu?.level === level)
    .map(({ winner, cpu }) => (winner === null ? 'draw' : winner === cpu!.side ? 'loss' : 'win'))
  return results.length >= length && results.slice(0, length).every((r) => r === result)
}

/** 同じレベルの平手に続けて負けていて、易しい練習をすすめるときか */
export const isLosingStreak = (records: readonly GameRecord[]): boolean =>
  hasStreak(records, 'loss', LOSSES_TO_STEP_DOWN)

/** 自由対戦のあとの、次の相手のすすめ。records は新しい順で、先頭がいま終わった対局 */
export function suggestNextOpponent(records: readonly GameRecord[]): NextOpponent | null {
  const level = records[0]?.cpu?.level
  if (level === undefined) return null
  if (hasStreak(records, 'win', WINS_TO_STEP_UP)) {
    const higher = CPU_LEVELS.find((other) => other === level + 1)
    return higher ? { kind: 'level', level: higher } : null
  }
  if (!isLosingStreak(records)) return null
  const lower = CPU_LEVELS.find((other) => other === level - 1)
  return lower ? { kind: 'level', level: lower } : { kind: 'handicap', handicap: 'two' }
}

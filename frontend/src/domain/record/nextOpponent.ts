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

/** records は新しい順で、先頭がいま終わった対局 */
export function suggestNextOpponent(records: readonly GameRecord[]): NextOpponent | null {
  const latest = records[0]
  if (!latest?.cpu || latest.handicap) return null
  const { level } = latest.cpu
  const results = records
    .filter((record) => !record.handicap && record.cpu?.level === level)
    .map(({ winner, cpu }) => (winner === null ? 'draw' : winner === cpu!.side ? 'loss' : 'win'))
  const streak = (result: 'win' | 'loss', length: number): boolean =>
    results.length >= length && results.slice(0, length).every((r) => r === result)

  if (streak('win', WINS_TO_STEP_UP)) {
    const higher = CPU_LEVELS.find((other) => other === level + 1)
    return higher ? { kind: 'level', level: higher } : null
  }
  if (!streak('loss', LOSSES_TO_STEP_DOWN)) return null
  const lower = CPU_LEVELS.find((other) => other === level - 1)
  return lower ? { kind: 'level', level: lower } : { kind: 'handicap', handicap: 'two' }
}

import type { GameRecord } from './types'

/** これだけ続けて負けたら、練習をすすめる */
const LOSSES_TO_PRACTICE = 3

/** 平手の CPU に、同じレベルで続けて負けているか。records は新しい順で、先頭がいま終わった対局 */
export function isLosingStreak(records: readonly GameRecord[]): boolean {
  const latest = records[0]
  if (!latest?.cpu || latest.handicap) return false
  const { level } = latest.cpu
  const recent = records
    .filter((record) => !record.handicap && record.cpu?.level === level)
    .slice(0, LOSSES_TO_PRACTICE)
  return (
    recent.length === LOSSES_TO_PRACTICE &&
    recent.every(({ winner, cpu }) => winner !== null && winner === cpu!.side)
  )
}

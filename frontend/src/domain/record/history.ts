import type { EndReason } from '../game/types'
import type { GameRecord, HistoryStats } from './types'

export function calculateStats(records: readonly GameRecord[]): HistoryStats {
  const total = records.length
  // 駒落ちは初めから差があるので、先手・後手の勝ちには数えない
  // 運営が終わらせた対局は勝敗がないので、勝率に入れない
  const even = records.filter((r) => !r.handicap && r.endReason !== 'stopped')
  const senteWins = even.filter((r) => r.winner === 'sente').length
  const goteWins = even.filter((r) => r.winner === 'gote').length
  const countBy = (reason: EndReason): number =>
    records.filter((r) => r.endReason === reason).length
  const perGame = (sum: number): number => (total === 0 ? 0 : Math.round(sum / total))
  const evenRate = (wins: number): number =>
    even.length === 0 ? 0 : Math.round((wins * 100) / even.length)
  return {
    total,
    senteWins,
    goteWins,
    senteWinRate: evenRate(senteWins),
    goteWinRate: evenRate(goteWins),
    draws: countBy('repetition') + countBy('moveLimit'),
    checkmates: countBy('checkmate'),
    resigns: countBy('resign'),
    perpetualChecks: countBy('perpetualCheck'),
    timeouts: countBy('timeout'),
    averageMoves: perGame(records.reduce((sum, r) => sum + r.totalMoves, 0)),
    averageSeconds: perGame(records.reduce((sum, r) => sum + r.elapsedSeconds, 0))
  }
}

export function createRecordId(now: Date): string {
  return `game_${now.getTime()}`
}

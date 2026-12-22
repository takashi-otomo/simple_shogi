import type { EndReason } from '../game/types'
import type { GameRecord, HistoryStats } from './types'

export function calculateStats(records: readonly GameRecord[]): HistoryStats {
  const total = records.length
  const senteWins = records.filter((r) => r.winner === 'sente').length
  const goteWins = records.filter((r) => r.winner === 'gote').length
  const countBy = (reason: EndReason): number =>
    records.filter((r) => r.endReason === reason).length
  const perGame = (sum: number): number => (total === 0 ? 0 : Math.round(sum / total))
  return {
    total,
    senteWins,
    goteWins,
    senteWinRate: perGame(senteWins * 100),
    goteWinRate: perGame(goteWins * 100),
    draws: countBy('repetition'),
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

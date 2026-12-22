import { playerName } from './pieces'
import type { EndReason, GameRecord, HistoryStats } from './types'

export const PAGE_SIZE = 10

export function calculateStats(records: GameRecord[]): HistoryStats {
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

export function paginate<T>(
  items: T[],
  page: number,
  pageSize: number = PAGE_SIZE
): { items: T[]; page: number; totalPages: number } {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize))
  const current = Math.min(Math.max(page, 1), totalPages)
  const start = (current - 1) * pageSize
  return { items: items.slice(start, start + pageSize), page: current, totalPages }
}

const REASON_LABELS: Record<EndReason, string> = {
  checkmate: '詰み',
  resign: '投了',
  repetition: '千日手',
  perpetualCheck: '連続王手の千日手',
  timeout: '時間切れ'
}

/** 対局結果を「勝敗」と「終局理由」の文言に分ける */
export function resultParts({ winner, endReason }: GameRecord): {
  outcome: string
  reason: string
} {
  const outcome = winner === null ? '引き分け' : `${playerName(winner)}の勝ち`
  return { outcome, reason: REASON_LABELS[endReason] }
}

export function resultLabel(record: GameRecord): string {
  const { outcome, reason } = resultParts(record)
  return `${outcome}（${reason}）`
}

export function createRecordId(now: Date): string {
  return `game_${now.getTime()}`
}

import { playerName } from '../domain/shogi/pieces'
import type { EndReason } from '../domain/game/types'
import type { GameRecord } from '../domain/record/types'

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

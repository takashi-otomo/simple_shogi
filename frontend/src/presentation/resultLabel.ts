import { sideTitle, type Handicap } from '../domain/shogi/handicap'
import { isWatch, type SessionCpu } from '../application/cpuWatch'
import type { Player } from '../domain/shogi/types'
import type { EndReason } from '../domain/game/types'
import type { GameRecord } from '../domain/record/types'

export const REASON_LABELS: Record<EndReason, string> = {
  checkmate: '詰み',
  noMoves: '指せる手なし',
  resign: '投了',
  repetition: '千日手',
  perpetualCheck: '連続王手の千日手',
  timeout: '時間切れ',
  abandoned: '通信切れ',
  moveLimit: '手数の上限',
  stopped: '運営による終了'
}

/** 勝者のない終わり方の見出し。千日手などは引き分け、運営が終わらせた対局は勝敗なし */
export const winnerlessTitle = (endReason: EndReason): string =>
  endReason === 'stopped' ? '勝敗なし' : '引き分け'

/**
 * 勝ち負けを伝えるときの呼び方。CPU との対局では「あなた」「CPU 」、人どうしと観戦では「先手」「後手」（駒落ちでは「下手」「上手」）。
 * 「の」「が」をそのまま続けて書けるように、CPU だけは後ろに空白を付ける
 */
export function sideName(
  player: Player,
  cpu: SessionCpu | undefined,
  handicap: Handicap | null | undefined
): string {
  if (!cpu || isWatch(cpu)) return sideTitle(player, handicap)
  return player === cpu.side ? 'CPU ' : 'あなた'
}

/** オンラインの対局での呼び方 */
export const personName = (player: Player, you: Player): string =>
  player === you ? 'あなた' : '相手'

/** 対局結果を「勝敗」と「終局理由」の文言に分ける */
export function resultParts({ winner, endReason, cpu, handicap }: GameRecord): {
  outcome: string
  reason: string
} {
  const outcome =
    winner === null ? winnerlessTitle(endReason) : `${sideName(winner, cpu, handicap)}の勝ち`
  return { outcome, reason: REASON_LABELS[endReason] }
}

export function resultLabel(record: GameRecord): string {
  const { outcome, reason } = resultParts(record)
  return `${outcome}（${reason}）`
}

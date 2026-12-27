/** 終わった対局の形勢を、CPU の読みで調べる。考え方の説明は docs/cpu-player.md */
import { opponent } from '../shogi/pieces'
import type { Player, Position } from '../shogi/types'
import { listLegalMoves } from './legalMoves'
import { findMate } from './mate'
import { MATE_SCORE, search } from './search'

/** 調べ方の版。読み方や点の付け方を変えたら上げる。前の版の結果は使わず、調べ直す */
export const ANALYSIS_VERSION = 1

/** 対局 1 局分の結果 */
export interface GameAnalysis {
  readonly version: number
  /** 0 手目から最後までの形勢（手数 + 1 件） */
  readonly evaluations: readonly Evaluation[]
}

/** 1 つの局面の形勢 */
export interface Evaluation {
  /** 先手から見た点。歩 1 枚が 100。±EVALUATION_LIMIT で止める */
  readonly score: number
  /** 詰みか、短い詰みが見つかったときの勝つ側。見つからないだけでは「詰まない」とは言えない */
  readonly mate?: Player
}

/** 点の上限。これ以上の差は、どれも「はっきり有利」として同じに扱う */
export const EVALUATION_LIMIT = 3000

/** 指した側がこれ以上損をした手を「大きく動いた手」とする（銀と桂の間くらいの損） */
const SWING = 400

const LIMITS = { depth: 2, quiescence: true, maxNodes: 10_000 }
const MATE_LIMITS = { plies: 3, maxNodes: 1000 }

const clamp = (score: number) =>
  Math.round(Math.max(-EVALUATION_LIMIT, Math.min(EVALUATION_LIMIT, score)))

const mateFor = (winner: Player): Evaluation => ({
  score: winner === 'sente' ? EVALUATION_LIMIT : -EVALUATION_LIMIT,
  mate: winner
})

export function analyzePosition(position: Position): Evaluation {
  const { turn } = position
  if (listLegalMoves(position).length === 0) return mateFor(opponent(turn))
  if (findMate(position, MATE_LIMITS).kind === 'mate') return mateFor(turn)
  const { score } = search(position, LIMITS).candidates[0]
  if (Math.abs(score) >= MATE_SCORE / 2) return mateFor(score > 0 ? turn : opponent(turn))
  // -0 を残さないよう、0 から引く
  return { score: clamp(turn === 'sente' ? score : 0 - score) }
}

export interface TurningPoint {
  /** 何手目か（1 から） */
  readonly ply: number
  /** swing: 指した側が大きく損をした。missedMate: 指した側に短い詰みがあったのに逃した */
  readonly kind: 'swing' | 'missedMate'
}

/** 指した側が、その手で失った点 */
const lossOf = (before: Evaluation, after: Evaluation, mover: Player) =>
  (clamp(before.score) - clamp(after.score)) * (mover === 'sente' ? 1 : -1)

const moverOf = (ply: number, first: Player): Player => (ply % 2 === 1 ? first : opponent(first))

/** 流れが変わった手。evaluations は 0 手目から順に並べた形勢、first は 1 手目を指した側 */
export function turningPoints(
  evaluations: readonly Evaluation[],
  first: Player
): readonly TurningPoint[] {
  const found: TurningPoint[] = []
  for (let ply = 1; ply < evaluations.length; ply += 1) {
    const before = evaluations[ply - 1]
    const after = evaluations[ply]
    const mover = moverOf(ply, first)
    if (before.mate === mover) {
      if (after.mate !== mover) found.push({ ply, kind: 'missedMate' })
      continue
    }
    if (lossOf(before, after, mover) >= SWING) found.push({ ply, kind: 'swing' })
  }
  return found
}

/** 流れが変わった手のうち、指した側がいちばん大きく損をした手。なければ null */
export function keyMove(evaluations: readonly Evaluation[], first: Player): TurningPoint | null {
  const loss = ({ ply }: TurningPoint) =>
    lossOf(evaluations[ply - 1], evaluations[ply], moverOf(ply, first))
  return turningPoints(evaluations, first).reduce<TurningPoint | null>(
    (best, point) => (best && loss(best) >= loss(point) ? best : point),
    null
  )
}

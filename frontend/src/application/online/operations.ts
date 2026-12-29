/**
 * オンラインの対局での、盤と持ち駒の操作の数え方。使いやすくするために、終局のときに 1 度だけ部屋へ送る。
 * どの駒をどこへ動かそうとしたかは残さない
 */
import { pieceAt } from '../../domain/shogi/board'
import { sameSquare } from '../../domain/shogi/square'
import type { HandPieceType, Square } from '../../domain/shogi/types'
import type { GameSession } from '../gameSession'
import type { OperationReport, ScreenKind } from './protocol'

export type Tap =
  | { readonly square: Square; readonly hand?: undefined }
  | { readonly hand: HandPieceType; readonly square?: undefined }

export interface Operations {
  /** 駒を選んだ後に、別の駒を選び直した回数 */
  readonly reselects: number
  /** 指せない所を押した回数 */
  readonly misses: number
  /** 相手が指してから、最初に触るまでの時間（ミリ秒）。1 手に 1 つ */
  readonly firstTouches: readonly number[]
  /** 最後に触った手番。何手指した後か */
  readonly touchedPly: number | null
}

export const NO_OPERATIONS: Operations = {
  reselects: 0,
  misses: 0,
  firstTouches: [],
  touchedPly: null
}

/** これより長い時間は、この長さとして数える */
const MAX_TOUCH_MS = 3_600_000

type Kind = 'select' | 'reselect' | 'cancel' | 'move' | 'miss'

function kindOf({ selection, legalTargets, game: { position } }: GameSession, tap: Tap): Kind {
  const select = selection ? 'reselect' : 'select'
  if (tap.hand !== undefined) {
    if (position.hands[position.turn][tap.hand] < 1) return 'miss'
    return selection?.kind === 'hand' && selection.pieceType === tap.hand ? 'cancel' : select
  }
  const { square } = tap
  if (selection && legalTargets.some((target) => sameSquare(target, square))) return 'move'
  if (selection?.kind === 'square' && sameSquare(selection.square, square)) return 'cancel'
  return pieceAt(position.board, square)?.owner === position.turn ? select : 'miss'
}

/**
 * 押す前の対局から数える。自分の番でなければ、何も変えない
 * @param turnMs 自分の番になってからの長さ（ミリ秒）
 */
export function countTap(
  before: Operations,
  session: GameSession,
  tap: Tap,
  turnMs: number
): Operations {
  const { game, online, pendingPromotion } = session
  if (game.status !== 'playing' || online?.you !== game.position.turn || pendingPromotion) {
    return before
  }
  const kind = kindOf(session, tap)
  const ply = game.kifu.length
  // 対局の最初の手は、相手が指した後ではないので、時間を数えない
  const touchesFirst = ply > 0 && before.touchedPly !== ply
  return {
    reselects: before.reselects + (kind === 'reselect' ? 1 : 0),
    misses: before.misses + (kind === 'miss' ? 1 : 0),
    firstTouches: touchesFirst
      ? [...before.firstTouches, Math.min(MAX_TOUCH_MS, Math.max(0, Math.round(turnMs)))]
      : before.firstTouches,
    touchedPly: ply
  }
}

/** 部屋へ送る形。時間は、中央の値だけにする */
export function reportOperations(
  { reselects, misses, firstTouches }: Operations,
  screen: ScreenKind
): OperationReport {
  const sorted = [...firstTouches].sort((a, b) => a - b)
  return { screen, reselects, misses, firstTouchMs: sorted[sorted.length >> 1] ?? null }
}

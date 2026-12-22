import { pieceAt } from '../shogi/board'
import { sameSquare } from '../shogi/square'
import { formatMove } from '../shogi/kifu'
import { canPromote, mustPromote } from '../shogi/promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isInCheck
} from '../shogi/rules'
import type { MoveCommand } from '../shogi/moveCommand'
import type { KifuEntry, Move, Position, Square } from '../shogi/types'

export type AdvanceResult =
  | { readonly ok: true; readonly position: Position; readonly entry: KifuEntry }
  | { readonly ok: false; readonly reason: 'illegal' | 'promotionChoiceRequired' }

const includes = (squares: readonly Square[], target: Square): boolean =>
  squares.some((square) => sameSquare(square, target))

/**
 * 合法な 1 手を進め、次の局面と棋譜の 1 手を返す。対局と再生の両方で使う。
 * 終局の判定はしない（playMove が行う）
 * @param previous 直前の手（棋譜の「同」の表記に使う）
 */
export function advance(
  position: Position,
  previous: Move | null,
  command: MoveCommand
): AdvanceResult {
  if (command.kind === 'drop') {
    const { pieceType, to } = command
    if (!includes(getLegalDropTargets(position, pieceType), to)) {
      return { ok: false, reason: 'illegal' }
    }
    return record(position, previous, applyDrop(position, pieceType, to), false)
  }

  const { from, to } = command
  const piece = pieceAt(position.board, from)
  if (!piece || !includes(getLegalMoveTargets(position, from), to)) {
    return { ok: false, reason: 'illegal' }
  }
  const forced = mustPromote(piece, to)
  const selectable = !forced && canPromote(piece, from, to)
  if (selectable && command.promote === undefined) {
    return { ok: false, reason: 'promotionChoiceRequired' }
  }
  const promote = forced || (selectable && command.promote === true)
  return record(position, previous, applyBoardMove(position, from, to, promote), forced)
}

function record(
  before: Position,
  previous: Move | null,
  { position, move }: { position: Position; move: Move },
  forcedPromotion: boolean
): AdvanceResult {
  const entry: KifuEntry = {
    move,
    // 表記（右・左など）は指す前の局面で決まる
    notation: formatMove(move, previous, before),
    forcedPromotion,
    check: isInCheck(position.board, position.turn)
  }
  return { ok: true, position, entry }
}

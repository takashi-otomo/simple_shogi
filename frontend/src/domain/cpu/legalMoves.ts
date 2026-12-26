/** CPU が調べる手を並べる。合法かどうかは shogi/rules.ts の判定をそのまま使う */
import { pieceAt } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import { HAND_ORDER } from '../shogi/pieces'
import { canPromote, mustPromote } from '../shogi/promotion'
import { applyBoardMove, applyDrop, getLegalDropTargets, getLegalMoveTargets } from '../shogi/rules'
import { ALL_SQUARES } from '../shogi/square'
import type { Piece, Position, Square } from '../shogi/types'

/** その移動で選べる「成るか」の値。行き所のない駒になるなら、成る手だけ */
function promotionChoices(piece: Piece, from: Square, to: Square): readonly boolean[] {
  if (mustPromote(piece, to)) return [true]
  return canPromote(piece, from, to) ? [true, false] : [false]
}

/** 手番側の合法手をすべて並べる。成る手と成らない手は別の手として数える */
export function listLegalMoves(position: Position): readonly MoveCommand[] {
  const boardMoves = ALL_SQUARES.flatMap((from) => {
    const piece = pieceAt(position.board, from)
    if (piece?.owner !== position.turn) return []
    return getLegalMoveTargets(position, from).flatMap((to) =>
      promotionChoices(piece, from, to).map((promote): MoveCommand => ({
        kind: 'move',
        from,
        to,
        promote
      }))
    )
  })
  const drops = HAND_ORDER.flatMap((pieceType) =>
    getLegalDropTargets(position, pieceType).map((to): MoveCommand => ({
      kind: 'drop',
      pieceType,
      to
    }))
  )
  return [...boardMoves, ...drops]
}

/** listLegalMoves が並べた手を指した後の局面。合法かどうかは確かめない */
export function applyCommand(position: Position, command: MoveCommand): Position {
  return command.kind === 'drop'
    ? applyDrop(position, command.pieceType, command.to).position
    : applyBoardMove(position, command.from, command.to, command.promote === true).position
}

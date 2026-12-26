/** CPU が調べる手を並べる。合法かどうかは shogi/rules.ts の判定をそのまま使う */
import { pieceAt } from '../shogi/board'
import { getPseudoMoveTargets } from '../shogi/movement'
import type { MoveCommand } from '../shogi/moveCommand'
import { HAND_ORDER } from '../shogi/pieces'
import { canPromote, mustPromote } from '../shogi/promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isInCheck
} from '../shogi/rules'
import { ALL_SQUARES, sameSquare } from '../shogi/square'
import type { Move, Piece, Position, Square } from '../shogi/types'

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

/** 相手の駒を取る合法手だけを並べる。listLegalMoves から選ぶより速い */
export function listCaptures(position: Position): readonly MoveCommand[] {
  const { board, turn } = position
  return ALL_SQUARES.flatMap((from) => {
    const piece = pieceAt(board, from)
    if (piece?.owner !== turn) return []
    return getPseudoMoveTargets(board, from)
      .filter(
        (to) =>
          pieceAt(board, to) !== null &&
          !isInCheck(applyBoardMove(position, from, to, false).position.board, turn)
      )
      .flatMap((to) =>
        promotionChoices(piece, from, to).map((promote): MoveCommand => ({
          kind: 'move',
          from,
          to,
          promote
        }))
      )
  })
}

function play(position: Position, command: MoveCommand) {
  return command.kind === 'drop'
    ? applyDrop(position, command.pieceType, command.to)
    : applyBoardMove(position, command.from, command.to, command.promote === true)
}

/** listLegalMoves が並べた手を指した後の局面。合法かどうかは確かめない */
export function applyCommand(position: Position, command: MoveCommand): Position {
  return play(position, command).position
}

/** listLegalMoves が並べた手を、棋譜に残す形にする */
export function toMove(position: Position, command: MoveCommand): Move {
  return play(position, command).move
}

/** listLegalMoves が並べた手どうしが同じか */
export function sameCommand(a: MoveCommand, b: MoveCommand): boolean {
  if (!sameSquare(a.to, b.to)) return false
  if (a.kind === 'drop' || b.kind === 'drop') {
    return a.kind === 'drop' && b.kind === 'drop' && a.pieceType === b.pieceType
  }
  return sameSquare(a.from, b.from) && a.promote === b.promote
}

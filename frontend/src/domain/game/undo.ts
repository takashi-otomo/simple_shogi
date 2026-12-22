import { cloneBoard } from '../shogi/board'
import { demote } from '../shogi/promotion'
import type { Move, Position } from '../shogi/types'

/** move を指した直後の局面から、指す前の局面を作る */
export function revertMove(position: Position, move: Move): Position {
  const { player, to } = move
  const board = cloneBoard(position.board)
  const hand = { ...position.hands[player] }

  if (move.kind === 'drop') {
    board[to.row][to.col] = null
    hand[move.pieceType] += 1
  } else {
    // move.piece は動かす前の駒なので、成った手もそのまま不成に戻る
    board[move.from.row][move.from.col] = move.piece
    board[to.row][to.col] = move.captured
    if (move.captured) {
      const { type } = demote(move.captured)
      // 王は持ち駒にならない（applyBoardMove と対応）
      if (type !== 'king') hand[type] -= 1
    }
  }

  return { board, hands: { ...position.hands, [player]: hand }, turn: player }
}

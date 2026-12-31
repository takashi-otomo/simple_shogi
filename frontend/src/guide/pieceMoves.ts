import { getPseudoMoveTargets } from '../domain/shogi/movement'
import type { Board, Piece } from '../domain/shogi/types'

export type PieceMoveCell = 'empty' | 'target' | 'piece'

const BOARD_SIZE = 9
/** 駒を置く、盤の中央の段と筋 */
const CENTER = 4
/** 図に出す、駒のまわりのマスの数。桂馬の行き先（2 マス前）が入る */
const REACH = 2

/** 駒 1 つだけを置いた盤で行けるマスを、駒を中央にした 5×5 の図にする。上が相手の側 */
export function pieceMoveRows({
  type,
  promoted = false
}: Pick<Piece, 'type'> & { promoted?: boolean }): PieceMoveCell[][] {
  const piece: Piece = { type, promoted, owner: 'sente' }
  const board: Board = Array.from({ length: BOARD_SIZE }, (_, row) =>
    Array.from({ length: BOARD_SIZE }, (_, col) =>
      row === CENTER && col === CENTER ? piece : null
    )
  )
  const targets = getPseudoMoveTargets(board, { row: CENTER, col: CENTER })
  const span = Array.from({ length: REACH * 2 + 1 }, (_, i) => CENTER - REACH + i)
  return span.map((row) =>
    span.map((col) => {
      if (row === CENTER && col === CENTER) return 'piece'
      return targets.some((to) => to.row === row && to.col === col) ? 'target' : 'empty'
    })
  )
}

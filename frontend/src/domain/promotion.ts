import { canPieceTypePromote } from './pieces'
import { BOARD_SIZE } from './shogi/square'
import type { Piece, Player, Square } from './types'

/** 敵陣の奥から数えた段（0 = 最奥） */
function depth(player: Player, sq: Square): number {
  return player === 'sente' ? sq.row : BOARD_SIZE - 1 - sq.row
}

export function isInPromotionZone(player: Player, sq: Square): boolean {
  return depth(player, sq) <= 2
}

/** 移動元か移動先が敵陣で、成れる駒種かつ未成 */
export function canPromote(piece: Piece, from: Square, to: Square): boolean {
  if (piece.promoted || !canPieceTypePromote(piece.type)) return false
  return isInPromotionZone(piece.owner, from) || isInPromotionZone(piece.owner, to)
}

/** 行き所のない駒になるため成る必要があるか */
export function mustPromote(piece: Piece, to: Square): boolean {
  if (piece.promoted) return false
  const rank = depth(piece.owner, to)
  if (piece.type === 'pawn' || piece.type === 'lance') return rank === 0
  if (piece.type === 'knight') return rank <= 1
  return false
}

export function promote(piece: Piece): Piece {
  return { ...piece, promoted: canPieceTypePromote(piece.type) }
}

/** 持ち駒にするときに成りを戻す */
export function demote(piece: Piece): Piece {
  return { ...piece, promoted: false }
}

/** 局面に点を付ける。いまは駒の損得だけを見る（点の決め方は docs/cpu-player.md） */
import { HAND_ORDER, opponent } from '../shogi/pieces'
import type { HandPieceType, Piece, Player, Position } from '../shogi/types'

/** 駒の点。歩を 100 とする */
interface PieceValue {
  readonly board: number
  readonly promoted: number
  readonly hand: number
}

const PIECE_VALUES: Readonly<Record<HandPieceType, PieceValue>> = {
  pawn: { board: 100, promoted: 500, hand: 110 },
  lance: { board: 300, promoted: 500, hand: 320 },
  knight: { board: 350, promoted: 500, hand: 370 },
  silver: { board: 500, promoted: 550, hand: 530 },
  gold: { board: 550, promoted: 550, hand: 580 },
  bishop: { board: 800, promoted: 1100, hand: 850 },
  rook: { board: 1000, promoted: 1300, hand: 1050 }
}

/** 王は取られる前に終局するので、点を付けない */
function boardValue(piece: Piece): number {
  if (piece.type === 'king') return 0
  const value = PIECE_VALUES[piece.type]
  return piece.promoted ? value.promoted : value.board
}

/** player から見た局面の点。正なら player の駒得 */
export function evaluate(position: Position, player: Player): number {
  let score = 0
  for (const row of position.board) {
    for (const piece of row) {
      if (piece) score += piece.owner === player ? boardValue(piece) : -boardValue(piece)
    }
  }
  const own = position.hands[player]
  const other = position.hands[opponent(player)]
  for (const type of HAND_ORDER) score += (own[type] - other[type]) * PIECE_VALUES[type].hand
  return score
}

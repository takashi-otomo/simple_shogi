import { BOARD_SIZE } from './square'
import type { Board, Cell, Hand, Piece, PieceType, Player, Position, Square } from './types'

/** 九段目（先手の最奥）の行 */
const LAST_ROW = BOARD_SIZE - 1

const BACK_RANK: readonly PieceType[] = [
  'lance',
  'knight',
  'silver',
  'gold',
  'king',
  'gold',
  'silver',
  'knight',
  'lance'
]

/** 駒のない盤。局面を作る途中だけ書き換えてよい */
export function createEmptyBoard(): Cell[][] {
  return Array.from({ length: BOARD_SIZE }, () => Array<Piece | null>(BOARD_SIZE).fill(null))
}

/** 平手の初期配置 */
export function createInitialBoard(): Board {
  const board = createEmptyBoard()
  const place = (row: number, col: number, type: PieceType, owner: Player) => {
    board[row][col] = { type, owner, promoted: false }
  }
  BACK_RANK.forEach((type, col) => {
    place(0, col, type, 'gote')
    place(LAST_ROW, col, type, 'sente')
    place(2, col, 'pawn', 'gote')
    place(LAST_ROW - 2, col, 'pawn', 'sente')
  })
  place(1, 1, 'rook', 'gote')
  place(1, 7, 'bishop', 'gote')
  place(LAST_ROW - 1, 1, 'bishop', 'sente')
  place(LAST_ROW - 1, 7, 'rook', 'sente')
  return board
}

export function emptyHand(): Hand {
  return { rook: 0, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 }
}

export function createInitialPosition(): Position {
  return {
    board: createInitialBoard(),
    hands: { sente: emptyHand(), gote: emptyHand() },
    turn: 'sente'
  }
}

/** 行を複製する。新しい局面を作る途中だけ書き換えてよい。駒オブジェクトは書き換えない前提で共有する */
export function cloneBoard(board: Board): Cell[][] {
  return board.map((row) => [...row])
}

export function pieceAt(board: Board, sq: Square): Piece | null {
  return board[sq.row][sq.col]
}

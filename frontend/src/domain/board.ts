import type { Board, Hand, Piece, PieceType, Player, Position, Square } from './types'

const SIZE = 9

const BACK_RANK: PieceType[] = [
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

const FILE_NAMES = '９８７６５４３２１'
const RANK_NAMES = '一二三四五六七八九'

/** 平手の初期配置 */
export function createInitialBoard(): Board {
  const board: Board = Array.from({ length: SIZE }, () => Array<Piece | null>(SIZE).fill(null))
  const place = (row: number, col: number, type: PieceType, owner: Player) => {
    board[row][col] = { type, owner, promoted: false }
  }
  BACK_RANK.forEach((type, col) => {
    place(0, col, type, 'gote')
    place(8, col, type, 'sente')
    place(2, col, 'pawn', 'gote')
    place(6, col, 'pawn', 'sente')
  })
  place(1, 1, 'rook', 'gote')
  place(1, 7, 'bishop', 'gote')
  place(7, 1, 'bishop', 'sente')
  place(7, 7, 'rook', 'sente')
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

/** 行を複製する。駒オブジェクトは書き換えない前提で共有する */
export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row])
}

export function isInside(sq: Square): boolean {
  return sq.row >= 0 && sq.row < SIZE && sq.col >= 0 && sq.col < SIZE
}

export function sameSquare(a: Square, b: Square): boolean {
  return a.row === b.row && a.col === b.col
}

export function pieceAt(board: Board, sq: Square): Piece | null {
  return board[sq.row][sq.col]
}

/** 全角筋 + 漢数字段 */
export function squareName(sq: Square): string {
  return `${FILE_NAMES[sq.col]}${RANK_NAMES[sq.row]}`
}

/** CPU の「好きな手」のクセ。決まった手順はなく、似た点の手の中で、好きな手を選びやすくする */
import { pieceAt } from '../shogi/board'
import type { MoveCommand } from '../shogi/moveCommand'
import type { PieceType, Position, Square } from '../shogi/types'

export type CpuTaste = 'pawn' | 'capture' | 'bishop' | 'drop' | 'rook' | 'knight'

export const CPU_TASTES: readonly CpuTaste[] = [
  'pawn',
  'capture',
  'bishop',
  'drop',
  'rook',
  'knight'
]

/** 好きな手に欠かせない駒。駒落ちで落としていると、そのクセは出ない */
export const TASTE_PIECE: Readonly<Partial<Record<CpuTaste, PieceType>>> = {
  bishop: 'bishop',
  rook: 'rook',
  knight: 'knight'
}

/**
 * クセで強くなる分を戻すために、noise にかける倍率。書いていないクセは 1 倍。
 * 同じ段階のクセなしと対局させて決めた（scripts/cpu/tastes.ts）
 */
export const TASTE_NOISE: Readonly<Partial<Record<CpuTaste, number>>> = {
  capture: 1.5,
  bishop: 0.75
}

/** 手番の側の自陣から見た段（0 が一番奥）と、右端からの筋（0〜8） */
function fromOwnSide({ row, col }: Square, turn: Position['turn']): Square {
  return turn === 'sente' ? { row, col: 8 - col } : { row: 8 - row, col }
}

/** 取りに行くと、取り返されて損をしやすい駒 */
const SMALL_PIECES: ReadonlySet<PieceType> = new Set(['pawn', 'lance', 'knight'])

/** 角道を開ける歩（先手なら７七の歩） */
const BISHOP_PAWN: Square = { row: 6, col: 6 }

/** 指す前の局面から見て、その手をどれだけ好むか（0〜1） */
export function tasteOf(position: Position, command: MoveCommand, taste: CpuTaste): number {
  if (command.kind === 'drop') {
    if (taste === 'drop') return 1
    return taste === 'bishop' && command.pieceType === 'bishop' ? 1 : 0
  }
  const { board, turn } = position
  const { from, to } = command
  const piece = pieceAt(board, from)
  if (!piece) return 0
  const target = pieceAt(board, to)
  const own = fromOwnSide(from, turn)
  const isPawn = piece.type === 'pawn' && !piece.promoted
  switch (taste) {
    case 'capture':
      // 大きい駒を取る手は、好みがなくても選ぶ。足すと強くなりすぎるので、小さい駒だけを好む
      return target && !target.promoted && SMALL_PIECES.has(target.type) ? 1 : 0
    case 'drop':
      return 0
    case 'pawn':
      // 端の筋の歩ほど好む。端から順に進んでいくように見せる
      return isPawn ? 1 - own.col / 16 : 0
    case 'knight':
      return piece.type === 'knight' && !piece.promoted ? 1 : 0
    case 'bishop':
      if (piece.type === 'bishop') return target?.type === 'bishop' ? 1 : 0
      return isPawn && own.row === BISHOP_PAWN.row && own.col === BISHOP_PAWN.col ? 1 : 0
    case 'rook': {
      const forward = fromOwnSide(to, turn).row < own.row
      if (piece.type === 'rook') return forward ? 1 : 0
      return isPawn && isAheadOfRook(position, from) ? 1 : 0
    }
  }
}

/** 自分の飛車と同じ筋で、飛車より前にいるか */
function isAheadOfRook({ board, turn }: Position, { row, col }: Square): boolean {
  return board.some((cells, rookRow) => {
    const piece = cells[col]
    if (piece?.type !== 'rook' || piece.owner !== turn) return false
    return turn === 'sente' ? row < rookRow : row > rookRow
  })
}

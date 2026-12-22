import type { Square } from '../types'

/**
 * マスと、筋・段・符号の変換。`9 - col` のような計算はこのファイルだけに書く。
 *
 * 座標系: board[row][col]
 *   row 0 = 一段目（後手の最奥）… row 8 = 九段目（先手の最奥）
 *   col 0 = ９筋（盤の左端）… col 8 = １筋（盤の右端）
 *   例: ７六 = { row: 5, col: 2 }
 */

/** 盤の一辺のマスの数 */
export const BOARD_SIZE = 9

const FILE_NAMES = '９８７６５４３２１'
const RANK_NAMES = '一二三四五六七八九'

/** 全 81 マス。上の段の左から順。共有しているので、外へ返すときは複製する */
export const ALL_SQUARES: readonly Square[] = Array.from(
  { length: BOARD_SIZE * BOARD_SIZE },
  (_, i) => ({ row: Math.floor(i / BOARD_SIZE), col: i % BOARD_SIZE })
)

export function isInside(sq: Square): boolean {
  return sq.row >= 0 && sq.row < BOARD_SIZE && sq.col >= 0 && sq.col < BOARD_SIZE
}

export function sameSquare(a: Square, b: Square): boolean {
  return a.row === b.row && a.col === b.col
}

/** 筋（1〜9。盤の右端が 1） */
export function fileOf(sq: Square): number {
  return BOARD_SIZE - sq.col
}

/** 段（1〜9。盤の上端が 1） */
export function rankOf(sq: Square): number {
  return sq.row + 1
}

/** 筋と段からマスを作る。盤の外ならエラー */
export function squareOf(file: number, rank: number): Square {
  const sq = { row: rank - 1, col: BOARD_SIZE - file }
  if (!Number.isInteger(file) || !Number.isInteger(rank) || !isInside(sq)) {
    throw new Error(`盤の外のマスです: ${file} 筋 ${rank} 段`)
  }
  return sq
}

/** 符号の筋と段（例: ７六 = '76'） */
export function squareCode(sq: Square): string {
  return `${fileOf(sq)}${rankOf(sq)}`
}

/** 符号の筋と段（例: '76' = ７六）をマスにする */
export function parseSquare(code: string): Square {
  if (!/^[1-9]{2}$/.test(code)) throw new Error(`マスの指定が正しくありません: ${code}`)
  return squareOf(Number(code[0]), Number(code[1]))
}

/** 全角筋 + 漢数字段（例: '７六'） */
export function squareName(sq: Square): string {
  return `${FILE_NAMES[sq.col]}${RANK_NAMES[sq.row]}`
}

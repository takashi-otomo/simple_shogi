/**
 * 説明文と赤枠の食い違いを見つける（層 2 の内容定義の版）。
 * 見出しと説明文で触れたマスに、その局面で駒があるのに赤枠が無ければ、説明と画像が合っていない。
 * 駒の無いマス（「２八から」の動かす前のマス、「８八を空けます」の空ける場所）は数えない
 */
import { pieceAt } from '../../domain/shogi/board'
import { squareName } from '../../domain/shogi/square'
import { tacticGame } from '../scenarios'
import type { GuideTacticScene } from '../types'

const SQUARE = /[１-９][一二三四五六七八九]/g
const MARKED = /aria-label\^="([１-９][一二三四五六七八九])"/

/**
 * 説明の言い回しで、赤枠を付けなくてよいマス（場面の id → マスと理由）。
 * 足すときは、なぜ赤枠が要らないかを reason に書く
 */
export const TEXT_MARK_EXCEPTIONS: Record<string, { squares: string[]; reason: string }> = {}

/** 説明で触れた、駒があるのに赤枠の無いマス（説明に出てきた順、重複なし） */
export function unmarkedSquares(scene: GuideTacticScene, moves: readonly string[]): string[] {
  const board = tacticGame(moves, scene.ply).game.position.board
  const occupied = new Set<string>()
  board.forEach((row, r) =>
    row.forEach((_, c) => {
      if (pieceAt(board, { row: r, col: c })) occupied.add(squareName({ row: r, col: c }))
    })
  )
  const marked = new Set(
    scene.highlights.flatMap((h) => {
      const m = 'css' in h.target ? MARKED.exec(h.target.css) : null
      return m ? [m[1]] : []
    })
  )
  const said = [scene.title, ...scene.body].join('\n').match(SQUARE) ?? []
  return [...new Set(said)].filter((sq) => occupied.has(sq) && !marked.has(sq))
}

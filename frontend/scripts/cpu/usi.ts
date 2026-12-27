/** USI（将棋ソフト共通の通信の決まり）と、このアプリの指し手の変換 */
import type { Game } from '../../src/domain/game/game'
import type { MoveCommand } from '../../src/domain/shogi/moveCommand'
import { parseSquare, squareCode } from '../../src/domain/shogi/square'
import type { HandPieceType, Move, Square } from '../../src/domain/shogi/types'

const LETTERS: Readonly<Record<HandPieceType, string>> = {
  rook: 'R',
  bishop: 'B',
  gold: 'G',
  silver: 'S',
  knight: 'N',
  lance: 'L',
  pawn: 'P'
}
const RANKS = 'abcdefghi'

/** ７六 は、このアプリでは '76'、USI では '7f' */
function toUsiSquare(square: Square): string {
  const [file, rank] = squareCode(square)
  return `${file}${RANKS[Number(rank) - 1]}`
}

const parseUsiSquare = (text: string): Square =>
  parseSquare(`${text[0]}${RANKS.indexOf(text[1]) + 1}`)

export function toUsiMove(move: Move | MoveCommand): string {
  if (move.kind === 'drop') return `${LETTERS[move.pieceType]}*${toUsiSquare(move.to)}`
  return `${toUsiSquare(move.from)}${toUsiSquare(move.to)}${move.promote ? '+' : ''}`
}

/** 指し手を読む。投了など、手でない文字なら null */
export function parseUsiMove(text: string): MoveCommand | null {
  const drop = /^([RBGSNLP])\*([1-9][a-i])$/.exec(text)
  if (drop) {
    const pieceType = (Object.keys(LETTERS) as HandPieceType[]).find((p) => LETTERS[p] === drop[1])
    return pieceType ? { kind: 'drop', pieceType, to: parseUsiSquare(drop[2]) } : null
  }
  const move = /^([1-9][a-i])([1-9][a-i])(\+?)$/.exec(text)
  if (!move) return null
  return {
    kind: 'move',
    from: parseUsiSquare(move[1]),
    to: parseUsiSquare(move[2]),
    promote: move[3] === '+'
  }
}

/** 平手の開始からの手順で、局面を伝える命令。千日手も相手のソフトに伝わる */
export function usiPosition({ kifu }: Pick<Game, 'kifu'>): string {
  const moves = kifu.map(({ move }) => toUsiMove(move))
  return ['position startpos', ...(moves.length > 0 ? ['moves', ...moves] : [])].join(' ')
}

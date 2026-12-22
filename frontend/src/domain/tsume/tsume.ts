/** 詰将棋の問題を局面にし、指した手を判定する */
import { createEmptyBoard, emptyHand } from '../shogi/board'
import { canPieceTypePromote, HAND_ORDER } from '../shogi/pieces'
import { encodeMove } from '../shogi/moveCode'
import { parseSquare } from '../shogi/square'
import type { Hand, HandPieceType, Piece, PieceType, Player, Position } from '../shogi/types'
import { createGameFrom, type Game } from '../game/game'
import type { TsumeProblem, TsumeStatus } from './types'

/** 1 組の駒の枚数（王を除く） */
const FULL_SET: Hand = { rook: 2, bishop: 2, gold: 4, silver: 4, knight: 4, lance: 4, pawn: 18 }

function parsePiece(text: string, owner: Player): { piece: Piece; square: string } {
  const match = /^([a-z]+)(\+?) (\d\d)$/.exec(text)
  const type = match?.[1] as PieceType
  if (!match || (type !== 'king' && !HAND_ORDER.includes(type))) {
    throw new Error(`駒の書き方が正しくありません: ${text}`)
  }
  const promoted = match[2] === '+'
  if (promoted && !canPieceTypePromote(type)) throw new Error(`成れない駒です: ${text}`)
  return { piece: { type, owner, promoted }, square: match[3] }
}

/** 問題の最初の局面。攻方は先手、玉方は後手。盤にも攻方の持ち駒にもない駒は、すべて玉方が持つ */
export function tsumePosition({ attackers, defenders, hand }: TsumeProblem): Position {
  const board = createEmptyBoard()
  const sente: Record<HandPieceType, number> = { ...emptyHand() }
  const gote: Record<HandPieceType, number> = { ...FULL_SET }
  const take = (type: HandPieceType) => {
    if (gote[type] === 0) throw new Error(`駒の枚数が多すぎます: ${type}`)
    gote[type] -= 1
  }
  const pieces = [
    ...attackers.map((text) => parsePiece(text, 'sente')),
    ...defenders.map((text) => parsePiece(text, 'gote'))
  ]
  for (const { piece, square } of pieces) {
    const { row, col } = parseSquare(square)
    if (board[row][col]) throw new Error(`同じマスに駒が 2 枚あります: ${square}`)
    board[row][col] = piece
    if (piece.type !== 'king') take(piece.type)
  }
  for (const type of hand) {
    take(type)
    sente[type] += 1
  }
  return { board, hands: { sente, gote }, turn: 'sente' }
}

/** 問題を解き始める局面の対局 */
export function tsumeGame(problem: TsumeProblem): Game {
  return createGameFrom(tsumePosition(problem))
}

/**
 * 指した手から、解けたかどうかを決める。詰めば、正解の手順と違っていても正解。
 * 攻方が正解の手順から外れて詰まなければ、その時点で不正解
 */
export function judgeTsume({ solution }: TsumeProblem, game: Game): TsumeStatus {
  if (game.status === 'finished') {
    return game.result.endReason === 'checkmate' && game.result.winner === 'sente'
      ? 'correct'
      : 'incorrect'
  }
  const { kifu } = game
  const onSolution =
    kifu.length < solution.length && kifu.every(({ move }, i) => encodeMove(move) === solution[i])
  return onSolution ? 'solving' : 'incorrect'
}

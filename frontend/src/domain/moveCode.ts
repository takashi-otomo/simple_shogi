/**
 * 指し手を短い文字列にする（対局履歴に保存し、再生と棋譜の書き出しに使う）。
 *
 * 形式（遊び方ガイドのシナリオと同じ）:
 * - '7776'      ７七から７六へ動かす
 * - '8822+'     成る（成りを選べる手だけ）
 * - '8822='     成らない（成りを選べる手だけ）
 * - 'bishop*55' 持ち駒の角を５五に打つ
 * 行き所のない段へ動く手は、記号が無くても成る（画面と同じ自動の成り）。
 */
import { createInitialPosition, pieceAt } from './board'
import { formatMove } from './kifu'
import { HAND_ORDER } from './pieces'
import { canPromote, mustPromote } from './promotion'
import {
  applyBoardMove,
  applyDrop,
  getLegalDropTargets,
  getLegalMoveTargets,
  isInCheck
} from './rules'
import type { HandPieceType, KifuEntry, Move, Position, Square } from './types'

const squareCode = ({ row, col }: Square): string => `${9 - col}${row + 1}`

function parseSquare(code: string): Square {
  if (!/^[1-9]{2}$/.test(code)) throw new Error(`マスの指定が正しくありません: ${code}`)
  return { row: Number(code[1]) - 1, col: 9 - Number(code[0]) }
}

const includes = (squares: Square[], target: Square): boolean =>
  squares.some((s) => s.row === target.row && s.col === target.col)

export function encodeMove(move: Move): string {
  if (move.kind === 'drop') return `${move.pieceType}*${squareCode(move.to)}`
  const base = `${squareCode(move.from)}${squareCode(move.to)}`
  if (!canPromote(move.piece, move.from, move.to)) return base
  // 行き所のない段へは必ず成るので、記号を付けない
  if (move.promote && mustPromote(move.piece, move.to)) return base
  return `${base}${move.promote ? '+' : '='}`
}

/** 指し手の文字列を局面に適用する。形式が正しくない・合法でない手はエラー */
export function applyMoveCode(
  position: Position,
  code: string
): { position: Position; move: Move } {
  const drop = /^([a-z]+)\*(\d\d)$/.exec(code)
  if (drop) {
    const pieceType = drop[1] as HandPieceType
    if (!HAND_ORDER.includes(pieceType)) throw new Error(`打てない駒です: ${code}`)
    const to = parseSquare(drop[2])
    if (!includes(getLegalDropTargets(position, pieceType), to)) {
      throw new Error(`打てない手です: ${code}`)
    }
    return applyDrop(position, pieceType, to)
  }

  const match = /^(\d\d)(\d\d)([+=]?)$/.exec(code)
  if (!match) throw new Error(`指し手の形式が正しくありません: ${code}`)
  const from = parseSquare(match[1])
  const to = parseSquare(match[2])
  const piece = pieceAt(position.board, from)
  if (!piece || !includes(getLegalMoveTargets(position, from), to)) {
    throw new Error(`指せない手です: ${code}`)
  }
  const promote = canPromote(piece, from, to) && (match[3] === '+' || mustPromote(piece, to))
  return applyBoardMove(position, from, to, promote)
}

/** 初期配置から指し手の列を順に指す。positions は 0 手目から最後までの局面（手数 + 1 件） */
export function replayMoveCodes(codes: readonly string[]): {
  positions: Position[]
  entries: KifuEntry[]
} {
  const positions: Position[] = [createInitialPosition()]
  const entries: KifuEntry[] = []
  for (const code of codes) {
    const before = positions[positions.length - 1]
    const { position, move } = applyMoveCode(before, code)
    const forcedPromotion = move.kind === 'move' && move.promote && mustPromote(move.piece, move.to)
    entries.push({
      move,
      notation: formatMove(move, entries.at(-1)?.move ?? null, before),
      forcedPromotion,
      check: isInCheck(position.board, position.turn)
    })
    positions.push(position)
  }
  return { positions, entries }
}

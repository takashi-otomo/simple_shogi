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
import { HAND_ORDER } from './pieces'
import { canPromote, mustPromote } from './promotion'
import type { MoveCommand } from './moveCommand'
import { parseSquare, squareCode } from './square'
import type { HandPieceType, Move } from './types'

export function encodeMove(move: Move): string {
  if (move.kind === 'drop') return `${move.pieceType}*${squareCode(move.to)}`
  const base = `${squareCode(move.from)}${squareCode(move.to)}`
  if (!canPromote(move.piece, move.from, move.to)) return base
  // 行き所のない段へは必ず成るので、記号を付けない
  if (move.promote && mustPromote(move.piece, move.to)) return base
  return `${base}${move.promote ? '+' : '='}`
}

/** 指し手の文字列を読む。形式が正しくなければエラー（指せるかどうかは確かめない） */
export function parseMoveCode(code: string): MoveCommand {
  const drop = /^([a-z]+)\*(\d\d)$/.exec(code)
  if (drop) {
    const pieceType = drop[1] as HandPieceType
    if (!HAND_ORDER.includes(pieceType)) throw new Error(`打てない駒です: ${code}`)
    return { kind: 'drop', pieceType, to: parseSquare(drop[2]) }
  }
  const match = /^(\d\d)(\d\d)([+=]?)$/.exec(code)
  if (!match) throw new Error(`指し手の形式が正しくありません: ${code}`)
  const command = {
    kind: 'move',
    from: parseSquare(match[1]),
    to: parseSquare(match[2])
  } as const
  return match[3] === '' ? command : { ...command, promote: match[3] === '+' }
}

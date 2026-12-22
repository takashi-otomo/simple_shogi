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
import { createInitialPosition } from './board'
import { advance } from './game/advance'
import { HAND_ORDER } from './pieces'
import { canPromote, mustPromote } from './promotion'
import type { MoveCommand } from './shogi/moveCommand'
import type { HandPieceType, KifuEntry, Move, Position, Square } from './types'

const squareCode = ({ row, col }: Square): string => `${9 - col}${row + 1}`

/** 符号の筋と段（例: '76' = ７六）をマスにする */
export function parseSquare(code: string): Square {
  if (!/^[1-9]{2}$/.test(code)) throw new Error(`マスの指定が正しくありません: ${code}`)
  return { row: Number(code[1]) - 1, col: 9 - Number(code[0]) }
}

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

/** 初期配置から指し手の列を順に指す。positions は 0 手目から最後までの局面（手数 + 1 件） */
export function replayMoveCodes(codes: readonly string[]): {
  positions: Position[]
  entries: KifuEntry[]
} {
  const positions: Position[] = [createInitialPosition()]
  const entries: KifuEntry[] = []
  for (const code of codes) {
    const command = parseMoveCode(code)
    const result = advance(
      positions[positions.length - 1],
      entries.at(-1)?.move ?? null,
      // 成りを選べる手に記号のない記録は、成らない手として読む（保存した記録の互換）
      command.kind === 'move' ? { ...command, promote: command.promote ?? false } : command
    )
    if (!result.ok) throw new Error(`指せない手です: ${code}`)
    entries.push(result.entry)
    positions.push(result.position)
  }
  return { positions, entries }
}

import { handicapPosition, type Handicap } from '../shogi/handicap'
import { parseMoveCode } from '../shogi/moveCode'
import type { KifuEntry, Position } from '../shogi/types'
import { advance } from './advance'

/** 始まりの局面（省略すると handicap の初期配置。それも省略すると平手）から、指し手の列を順に指す。positions は 0 手目から最後までの局面（手数 + 1 件） */
export function replayMoveCodes(
  codes: readonly string[],
  handicap: Handicap | null = null,
  start: Position = handicapPosition(handicap)
): {
  readonly positions: readonly Position[]
  readonly entries: readonly KifuEntry[]
} {
  const positions: Position[] = [start]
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

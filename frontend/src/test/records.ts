/** テスト用に、CPU との対局の記録を作る */
import type { CpuLevel } from '../domain/cpu/levels'
import type { CpuStyle } from '../domain/cpu/style'
import type { GameRecord } from '../domain/record/types'
import type { Handicap } from '../domain/shogi/handicap'
import { opponent } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'

let count = 0

/** result は人から見た勝敗。side は CPU が指す側 */
export function cpuRecord({
  level = 1,
  style = null,
  side = 'gote',
  result = 'win',
  handicap,
  usedUndo,
  endedAt = '2026-12-26T00:00:00.000Z'
}: {
  level?: CpuLevel
  style?: CpuStyle | null
  side?: Player
  result?: 'win' | 'loss' | 'draw'
  handicap?: Handicap
  usedUndo?: boolean
  endedAt?: string
} = {}): GameRecord {
  count += 1
  return {
    id: `game_test_${count}`,
    startedAt: endedAt,
    endedAt,
    winner: result === 'draw' ? null : result === 'win' ? opponent(side) : side,
    endReason: result === 'draw' ? 'repetition' : 'resign',
    totalMoves: 0,
    elapsedSeconds: 0,
    senteSeconds: 0,
    goteSeconds: 0,
    moves: [],
    cpu: { side, level, style },
    ...(handicap && { handicap }),
    ...(usedUndo && { usedUndo })
  }
}

import type { Game } from '../domain/game/game'
import { createRecordId } from '../domain/record/history'
import { createGameRecord } from '../domain/record/gameRecord'
import type { ClockState } from '../domain/clock/types'
import type { GameRecord } from '../domain/record/types'
import type { GameSettings } from '../domain/settings/types'
import { isWatch, type SessionCpu } from './cpuWatch'
import type { Clock } from './ports/clock'

/** 終局した対局の記録を作り、対局履歴に足して返す。観戦の対局は、履歴にも統計にも入れず null */
export function recordFinishedGame(
  { records, clock }: { records: { add(record: GameRecord): unknown }; clock: Clock },
  finished: {
    game: Game
    clock: ClockState
    startedAt: Date
    settings: Pick<GameSettings, 'players' | 'timeControl'>
    cpu?: SessionCpu
    usedUndo?: boolean
  }
): GameRecord | null {
  const { cpu } = finished
  if (isWatch(cpu)) return null
  const endedAt = clock.now()
  const record = createGameRecord({ ...finished, cpu, id: createRecordId(endedAt), endedAt })
  records.add(record)
  return record
}

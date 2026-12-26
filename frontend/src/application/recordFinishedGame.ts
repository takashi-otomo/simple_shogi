import type { Game } from '../domain/game/game'
import { createRecordId } from '../domain/record/history'
import { createGameRecord } from '../domain/record/gameRecord'
import type { ClockState } from '../domain/clock/types'
import type { GameRecord } from '../domain/record/types'
import type { GameSettings } from '../domain/settings/types'
import { isWatch, type SessionCpu } from './cpuWatch'
import type { Clock } from './ports/clock'

/** 終局した対局の記録を作り、対局履歴に足す。観戦の対局は、履歴にも統計にも入れない */
export function recordFinishedGame(
  { records, clock }: { records: { add(record: GameRecord): unknown }; clock: Clock },
  finished: {
    game: Game
    clock: ClockState
    startedAt: Date
    settings: Pick<GameSettings, 'players' | 'timeControl'>
    cpu?: SessionCpu
  }
): void {
  const { cpu } = finished
  if (isWatch(cpu)) return
  const endedAt = clock.now()
  records.add(createGameRecord({ ...finished, cpu, id: createRecordId(endedAt), endedAt }))
}

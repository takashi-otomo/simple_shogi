import type { CpuOpponent } from '../domain/cpu/opponent'
import type { Game } from '../domain/game/game'
import { createRecordId } from '../domain/record/history'
import { createGameRecord } from '../domain/record/gameRecord'
import type { ClockState } from '../domain/clock/types'
import type { GameRecord } from '../domain/record/types'
import type { GameSettings } from '../domain/settings/types'
import type { Clock } from './ports/clock'

/** 終局した対局の記録を作り、対局履歴に足す */
export function recordFinishedGame(
  { records, clock }: { records: { add(record: GameRecord): unknown }; clock: Clock },
  finished: {
    game: Game
    clock: ClockState
    startedAt: Date
    settings: Pick<GameSettings, 'players' | 'timeControl'>
    cpu?: CpuOpponent | null
  }
): void {
  const endedAt = clock.now()
  records.add(createGameRecord({ ...finished, id: createRecordId(endedAt), endedAt }))
}

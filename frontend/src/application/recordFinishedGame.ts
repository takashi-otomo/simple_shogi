import type { Game } from '../domain/game/game'
import { createRecordId } from '../domain/history'
import { createGameRecord } from '../domain/record/gameRecord'
import type { ClockState, GameRecord, GameSettings } from '../domain/types'
import type { Clock } from './ports/clock'

/** 終局した対局の記録を作り、対局履歴に足す */
export function recordFinishedGame(
  { records, clock }: { records: { add(record: GameRecord): unknown }; clock: Clock },
  finished: { game: Game; clock: ClockState; startedAt: Date; settings: GameSettings }
): void {
  const endedAt = clock.now()
  records.add(createGameRecord({ ...finished, id: createRecordId(endedAt), endedAt }))
}

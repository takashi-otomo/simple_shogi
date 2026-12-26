import { useCallback, useState } from 'react'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { GameRecord } from '../domain/record/types'

export function useGameHistory(repository: GameRecordRepository): {
  records: readonly GameRecord[]
  add(record: GameRecord): void
  update(record: GameRecord): void
  remove(id: string): void
  clear(): void
} {
  const [records, setRecords] = useState(() => repository.load())

  const add = useCallback((record: GameRecord) => setRecords(repository.add(record)), [repository])
  const update = useCallback(
    (record: GameRecord) => setRecords(repository.update(record)),
    [repository]
  )
  const remove = useCallback((id: string) => setRecords(repository.remove(id)), [repository])
  const clear = useCallback(() => setRecords(repository.clear()), [repository])

  return { records, add, update, remove, clear }
}

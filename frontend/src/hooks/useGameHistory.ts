import { useCallback, useState } from 'react'
import { clearHistory, loadHistory, removeRecord, saveRecord } from '../domain/history'
import type { GameRecord } from '../domain/types'

export function useGameHistory(storage?: Storage): {
  records: GameRecord[]
  add(record: GameRecord): void
  remove(id: string): void
  clear(): void
} {
  const [records, setRecords] = useState(() => loadHistory(storage))

  const add = useCallback(
    (record: GameRecord) => setRecords(saveRecord(record, storage)),
    [storage]
  )
  const remove = useCallback((id: string) => setRecords(removeRecord(id, storage)), [storage])
  const clear = useCallback(() => setRecords(clearHistory(storage)), [storage])

  return { records, add, remove, clear }
}

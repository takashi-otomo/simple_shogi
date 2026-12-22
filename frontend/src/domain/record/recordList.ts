import type { GameRecord } from './types'

/** 残しておく対局の数 */
export const MAX_RECORDS = 100

/** 新しい記録を先頭に足し、上限を超えた古い記録を捨てる */
export function prependRecord(
  records: readonly GameRecord[],
  record: GameRecord
): readonly GameRecord[] {
  return [record, ...records].slice(0, MAX_RECORDS)
}

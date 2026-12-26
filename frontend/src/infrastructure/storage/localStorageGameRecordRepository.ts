import type { GameRecordRepository } from '../../domain/record/gameRecordRepository'
import { MAX_RECORDS, prependRecord } from '../../domain/record/recordList'
import type { GameRecord } from '../../domain/record/types'
import { decodeLegacyRecords, decodeRecords, encodeRecords } from './gameRecordCodec'

export const HISTORY_STORAGE_KEY = 'shogi_game_history_v2'
/** 旧 Vue 版の保存キー（読み込むだけで、消さない） */
const LEGACY_STORAGE_KEY = 'shogi_game_history'

export function createLocalStorageGameRecordRepository(
  storage: Storage = window.localStorage
): GameRecordRepository {
  const write = (records: readonly GameRecord[]): readonly GameRecord[] => {
    try {
      storage.setItem(HISTORY_STORAGE_KEY, encodeRecords(records))
    } catch (error) {
      // 容量超過などで保存できなくても、対局は続けられるようにする
      console.error('対局履歴を保存できませんでした', error)
    }
    return records
  }

  const load = (): readonly GameRecord[] => {
    try {
      const raw = storage.getItem(HISTORY_STORAGE_KEY)
      if (raw !== null) return decodeRecords(raw)

      // 新しいキーがまだ無ければ、旧 Vue 版の履歴を引き継ぐ
      const legacy = storage.getItem(LEGACY_STORAGE_KEY)
      if (legacy === null) return []
      return write(decodeLegacyRecords(legacy).slice(0, MAX_RECORDS))
    } catch {
      return []
    }
  }

  return {
    load,
    add: (record) => write(prependRecord(load(), record)),
    update: (record) => write(load().map((r) => (r.id === record.id ? record : r))),
    replaceAll: (records) => write(records.slice(0, MAX_RECORDS)),
    remove: (id) => write(load().filter((r) => r.id !== id)),
    clear: () => write([])
  }
}

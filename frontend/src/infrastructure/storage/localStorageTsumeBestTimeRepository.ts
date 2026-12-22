import type { TsumeBestTimes } from '../../domain/tsume/bestTimes'
import type { TsumeBestTimeRepository } from '../../domain/tsume/tsumeBestTimeRepository'

export const TSUME_BEST_TIMES_STORAGE_KEY = 'shogi_tsume_best_times_v1'

/** 読めた値のうち、時間として正しいものだけを残す */
function normalize(value: unknown): TsumeBestTimes {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).filter(([, ms]) => Number.isFinite(ms) && ms >= 0)
  )
}

export function createLocalStorageTsumeBestTimeRepository(
  storage: Storage = window.localStorage
): TsumeBestTimeRepository {
  return {
    load() {
      try {
        return normalize(JSON.parse(storage.getItem(TSUME_BEST_TIMES_STORAGE_KEY) ?? '{}'))
      } catch {
        return {}
      }
    },
    save(best) {
      try {
        storage.setItem(TSUME_BEST_TIMES_STORAGE_KEY, JSON.stringify(best))
      } catch {
        // 保存できなくても問題は解ける
      }
    }
  }
}

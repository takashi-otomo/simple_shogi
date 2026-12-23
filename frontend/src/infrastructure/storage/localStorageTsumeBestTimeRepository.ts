import type { TsumeBestTimes, TsumeSolve } from '../../domain/tsume/bestTimes'
import type { TsumeBestTimeRepository } from '../../domain/tsume/tsumeBestTimeRepository'

export const TSUME_BEST_TIMES_STORAGE_KEY = 'shogi_tsume_best_times_v1'

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

/** 1 問の記録を読む。ヒントができる前は、時間の数だけを保存していた。時間が正しくなければ null */
function toSolve(value: unknown): TsumeSolve | null {
  if (isAmount(value)) return { ms: value, hints: 0 }
  if (typeof value !== 'object' || value === null) return null
  const { ms, hints } = value as { ms?: unknown; hints?: unknown }
  return isAmount(ms) ? { ms, hints: isAmount(hints) ? hints : 0 } : null
}

/** 読めた値のうち、時間として正しいものだけを残す */
function normalize(value: unknown): TsumeBestTimes {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  return Object.fromEntries(
    Object.entries(value).flatMap(([id, item]) => {
      const solve = toSolve(item)
      return solve ? [[id, solve]] : []
    })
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

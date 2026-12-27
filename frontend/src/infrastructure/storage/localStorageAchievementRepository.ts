import { CPU_STYLES } from '../../domain/cpu/style'
import type { AchievementRepository } from '../../domain/record/achievementRepository'
import { ACHIEVEMENT_IDS, emptyProgress } from '../../domain/record/achievements'
import type { Achievement, AchievementProgress } from '../../domain/record/types'

export const ACHIEVEMENTS_STORAGE_KEY = 'shogi_achievements_v1'

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const isAchievement = (value: unknown): value is Achievement =>
  isObject(value) && typeof value.achievedAt === 'string' && typeof value.usedUndo === 'boolean'

const isStyleWin = (value: unknown): value is { usedUndo: boolean } =>
  isObject(value) && typeof value.usedUndo === 'boolean'

/** 知っている名前で、形の正しい項目だけを残す */
function pick<K extends string, V>(
  source: unknown,
  keys: readonly K[],
  isValid: (value: unknown) => value is V
): Partial<Record<K, V>> {
  const picked: Partial<Record<K, V>> = {}
  if (!isObject(source)) return picked
  for (const key of keys) {
    const value = source[key]
    if (isValid(value)) picked[key] = value
  }
  return picked
}

function decode(raw: string): AchievementProgress {
  try {
    const value: unknown = JSON.parse(raw)
    if (!isObject(value)) return emptyProgress
    return {
      achieved: pick(value.achieved, ACHIEVEMENT_IDS, isAchievement),
      styleWins: pick(value.styleWins, CPU_STYLES, isStyleWin)
    }
  } catch {
    return emptyProgress
  }
}

export function createLocalStorageAchievementRepository(
  storage: Storage = window.localStorage
): AchievementRepository {
  return {
    load() {
      try {
        const raw = storage.getItem(ACHIEVEMENTS_STORAGE_KEY)
        return raw === null ? null : decode(raw)
      } catch {
        return null
      }
    },
    save(progress) {
      try {
        storage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(progress))
      } catch (error) {
        // 保存できなくても、対局は続けられる
        console.error('達成を保存できませんでした', error)
      }
    }
  }
}

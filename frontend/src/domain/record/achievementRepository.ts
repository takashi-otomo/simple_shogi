import type { AchievementProgress } from './types'

/** 達成の保存先 */
export interface AchievementRepository {
  /** まだ保存していなければ null。壊れた保存データは、空の達成にする */
  load(): AchievementProgress | null
  save(progress: AchievementProgress): void
}

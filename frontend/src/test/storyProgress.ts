import type { CpuLevel } from '../domain/cpu/levels'
import { STORIES } from '../domain/cpu/story'
import { beatenUpTo, type StoryWins } from '../domain/record/storyProgress'
import { createLocalStorageStoryProgressRepository } from '../infrastructure/storage/localStorageStoryProgressRepository'

/** こもれび町で、そのレベルまでの全員に勝った進み。省くと全員 */
export const winsUpTo = (level: CpuLevel | null = 20): StoryWins => ({
  komorebi: beatenUpTo(STORIES.komorebi, level)
})

/** App を描画する前に、そのレベルまでの全員に勝ったことにしておく。省くと全員 */
export const saveWinsUpTo = (level?: CpuLevel | null) =>
  createLocalStorageStoryProgressRepository().save(winsUpTo(level))

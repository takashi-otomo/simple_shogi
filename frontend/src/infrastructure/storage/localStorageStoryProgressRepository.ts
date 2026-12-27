import { STORY_IDS } from '../../domain/cpu/story'
import type { StoryWins } from '../../domain/record/storyProgress'
import type { StoryProgressRepository } from '../../domain/record/storyProgressRepository'

export const STORY_PROGRESS_STORAGE_KEY = 'shogi_story_progress_v1'

/** 知っているストーリーの、文字列の id だけを残す。読めなければ null */
function decode(raw: string): StoryWins | null {
  const value: unknown = JSON.parse(raw)
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const saved = value as Record<string, unknown>
  return Object.fromEntries(
    STORY_IDS.flatMap((story) => {
      const ids = saved[story]
      return Array.isArray(ids) ? [[story, ids.filter((id) => typeof id === 'string')]] : []
    })
  )
}

export function createLocalStorageStoryProgressRepository(
  storage: Storage = window.localStorage
): StoryProgressRepository {
  return {
    load() {
      try {
        const raw = storage.getItem(STORY_PROGRESS_STORAGE_KEY)
        return raw === null ? null : decode(raw)
      } catch {
        return null
      }
    },
    save(wins) {
      try {
        storage.setItem(STORY_PROGRESS_STORAGE_KEY, JSON.stringify(wins))
      } catch (error) {
        // 保存できなくても、対局は続けられる
        console.error('ストーリーの進みを保存できませんでした', error)
      }
    }
  }
}

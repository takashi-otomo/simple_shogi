import { STORY_IDS } from '../../domain/cpu/story'
import { CHALLENGES } from '../../domain/cpu/challenge'
import type { StoryBadges, StoryWins } from '../../domain/record/storyProgress'
import type { StoryProgressRepository } from '../../domain/record/storyProgressRepository'

export const STORY_PROGRESS_STORAGE_KEY = 'shogi_story_progress_v1'
export const STORY_BADGES_STORAGE_KEY = 'shogi_story_badges_v1'

/** keys の項目のうち、一覧になっているものの、文字列の id だけを残す。読めなければ null */
function decodeLists(value: unknown, keys: readonly string[]) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const saved = value as Record<string, unknown>
  return Object.fromEntries(
    keys.flatMap((key) => {
      const ids = saved[key]
      return Array.isArray(ids)
        ? [[key, ids.filter((id): id is string => typeof id === 'string')]]
        : []
    })
  )
}

const decodeWins = (raw: string): StoryWins | null => decodeLists(JSON.parse(raw), STORY_IDS)

function decodeBadges(raw: string): StoryBadges {
  const saved: unknown = JSON.parse(raw)
  if (typeof saved !== 'object' || saved === null) return {}
  return Object.fromEntries(
    STORY_IDS.flatMap((story) => {
      const badges = decodeLists((saved as Record<string, unknown>)[story], CHALLENGES)
      return badges ? [[story, badges]] : []
    })
  )
}

export function createLocalStorageStoryProgressRepository(
  storage: Storage = window.localStorage
): StoryProgressRepository {
  const write = (key: string, value: unknown) => {
    try {
      storage.setItem(key, JSON.stringify(value))
    } catch (error) {
      // 保存できなくても、対局は続けられる
      console.error('ストーリーの進みを保存できませんでした', error)
    }
  }
  return {
    load() {
      try {
        const raw = storage.getItem(STORY_PROGRESS_STORAGE_KEY)
        return raw === null ? null : decodeWins(raw)
      } catch {
        return null
      }
    },
    save: (wins) => write(STORY_PROGRESS_STORAGE_KEY, wins),
    loadBadges() {
      try {
        return decodeBadges(storage.getItem(STORY_BADGES_STORAGE_KEY) ?? '{}')
      } catch {
        return {}
      }
    },
    saveBadges: (badges) => write(STORY_BADGES_STORAGE_KEY, badges)
  }
}

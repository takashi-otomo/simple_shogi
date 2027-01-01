/** ストーリーを進めて、挑めるようになったもの */
import type { Cast } from '../cpu/cast'
import type { StoryId } from '../cpu/character'
import type { CpuLevel } from '../cpu/levels'
import type { Beyonds } from './beyond'
import { challengesOpen, missingFor, type StoryBadges, type StoryWins } from './storyProgress'

interface Opened {
  readonly id: string
  readonly story: StoryId
}

export type Unlock =
  /** challenges は早指しと駒落ち、master は達人 */
  | (Opened & { readonly kind: 'challenges' | 'master' })
  /** レベル 20 の先の相手 */
  | (Opened & { readonly kind: 'beyond'; readonly level: CpuLevel })

/** そのストーリーの解放の id は、すべてこれで始まる */
export const unlockPrefix = (story: StoryId): string => `unlock:${story}:`

/** いまの進みで開いているもの。次の相手は、勝つたびに開いて多いので入れない */
export function unlocksOf(
  { ids, stories }: Cast,
  { wins, badges, beyonds }: { wins: StoryWins; badges: StoryBadges; beyonds: Beyonds }
): readonly Unlock[] {
  return ids.flatMap((story): Unlock[] => {
    const prefix = unlockPrefix(story)
    const worn = badges[story] ?? {}
    const unlocks: Unlock[] = []
    if (challengesOpen(stories[story], wins[story] ?? [])) {
      unlocks.push({ id: `${prefix}challenges`, kind: 'challenges', story })
    }
    if (stories[story].members.some(({ id }) => missingFor('master', worn, id).length === 0)) {
      unlocks.push({ id: `${prefix}master`, kind: 'master', story })
    }
    for (const { id, level } of beyonds[story]?.people ?? []) {
      unlocks.push({ id: prefix + id, kind: 'beyond', story, level })
    }
    return unlocks
  })
}

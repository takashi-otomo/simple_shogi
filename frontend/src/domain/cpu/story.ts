/** ストーリー: 全員がまとめて入れ替わる、CPU の人物の組（docs/story-switching.md） */
import type { CpuCharacter, StoryId } from './character'
import { KOMOREBI_MEMBERS } from './stories/komorebi'

export interface Story {
  readonly id: StoryId
  /** レベルの低い順 */
  readonly members: readonly CpuCharacter[]
}

export const STORIES: Readonly<Record<StoryId, Story>> = {
  komorebi: { id: 'komorebi', members: KOMOREBI_MEMBERS }
}

export const STORY_IDS = Object.keys(STORIES) as readonly StoryId[]

export const DEFAULT_STORY: StoryId = 'komorebi'

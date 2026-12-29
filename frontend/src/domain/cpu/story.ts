/** ストーリー: 全員がまとめて入れ替わる、CPU の人物の組（docs/story-switching.md） */
import type { CpuCharacter, StoryId } from './character'
import { APARTMENT_MEMBERS } from './stories/apartment'
import { GIRLS_SCHOOL_MEMBERS } from './stories/girlsSchool'
import { KOMOREBI_MEMBERS } from './stories/komorebi'

export interface Story {
  readonly id: StoryId
  /** draft は準備中。本番の画面には出さない */
  readonly status: 'public' | 'draft'
  /** ストーリーを選ぶ画面に絵を出す、代表の 3 人の id */
  readonly faces: readonly string[]
  /** レベルの低い順 */
  readonly members: readonly CpuCharacter[]
}

export const STORIES: Readonly<Record<StoryId, Story>> = {
  komorebi: {
    id: 'komorebi',
    status: 'public',
    faces: ['ginta', 'furiko', 'kumakichi'],
    members: KOMOREBI_MEMBERS
  },
  'girls-school': {
    id: 'girls-school',
    status: 'public',
    faces: ['shizuho', 'tomoka', 'uta'],
    members: GIRLS_SCHOOL_MEMBERS
  },
  apartment: {
    id: 'apartment',
    status: 'draft',
    faces: ['yoriko', 'shiho', 'izumi'],
    members: APARTMENT_MEMBERS
  }
}

export const STORY_IDS = Object.keys(STORIES) as readonly StoryId[]

/** だれでも選べるストーリー */
export const PUBLIC_STORY_IDS = STORY_IDS.filter((id) => STORIES[id].status === 'public')

export const DEFAULT_STORY: StoryId = 'komorebi'

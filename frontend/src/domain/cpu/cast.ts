/** いま画面に出すストーリーと人物。運営が一時的に外したものを除く（#506） */
import type { StoryId } from './character'
import { STORIES, type Story } from './story'

export type Stories = Readonly<Record<StoryId, Story>>

/** 外したもの。members は「ストーリーの id/人物の id」 */
export interface Hidden {
  readonly stories: readonly string[]
  readonly members: readonly string[]
}

export const NOTHING_HIDDEN: Hidden = { stories: [], members: [] }

export interface Cast {
  /** 選べるストーリー */
  readonly ids: readonly StoryId[]
  /** 外した人物を除いた一覧 */
  readonly stories: Stories
}

/** ids のうち、出してよいもの。全員を外したストーリーは、ストーリーごと外す */
export function createCast(ids: readonly StoryId[], hidden: Hidden): Cast {
  const shown = ids.filter(
    (id) =>
      !hidden.stories.includes(id) &&
      STORIES[id].members.some((member) => !hidden.members.includes(`${id}/${member.id}`))
  )
  // 1 つも残らないと遊べない。サーバーでも防いでいるので、その指定は読み違いとみなす
  if (shown.length === 0) return { ids, stories: STORIES }
  const stories = Object.fromEntries(
    Object.entries(STORIES).map(([id, story]) => [
      id,
      {
        ...story,
        members: story.members.filter((member) => !hidden.members.includes(`${id}/${member.id}`))
      }
    ])
  ) as unknown as Stories
  return { ids: shown, stories }
}

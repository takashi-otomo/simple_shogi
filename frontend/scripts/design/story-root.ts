/**
 * ストーリーの資料（docs と design）の置き場所。
 * 準備中のストーリーの資料は、このリポジトリに置かない。調べるときは、置いてある場所を STORY_ROOT で渡す
 */
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StoryId } from '../../src/domain/cpu/character'
import { STORIES } from '../../src/domain/cpu/story'

export const storyRoot = (given = process.env.STORY_ROOT): string =>
  given ? `${resolve(given)}/` : fileURLToPath(new URL('../../../', import.meta.url))

/**
 * 資料があるストーリーだけを残す。
 * 公開しているストーリーの資料が、このリポジトリにないときは止める（消えたのを見逃さないため）
 */
export function withSources<T extends { id: StoryId }>(
  stories: readonly T[],
  exists: (story: T) => boolean,
  given = process.env.STORY_ROOT
): T[] {
  const found = stories.filter(exists)
  const lost = stories.filter(
    (story) => !given && STORIES[story.id].status === 'public' && !found.includes(story)
  )
  if (lost.length) throw new Error(`資料がない: ${lost.map(({ id }) => id).join('、')}`)
  if (!found.length) throw new Error(`資料が 1 つもない: ${storyRoot(given)}`)
  return found
}

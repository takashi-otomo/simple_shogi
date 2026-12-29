import { describe, expect, it } from 'vitest'
import { openMembers } from '../record/storyProgress'
import { createCast, NOTHING_HIDDEN } from './cast'
import { PUBLIC_STORY_IDS, STORIES } from './story'

const [first, second, third] = STORIES.komorebi.members

describe('createCast', () => {
  it('何も外していなければ、そのまま', () => {
    const cast = createCast(PUBLIC_STORY_IDS, NOTHING_HIDDEN)
    expect(cast.ids).toEqual(PUBLIC_STORY_IDS)
    expect(cast.stories).toEqual(STORIES)
  })

  it('ストーリーを外す。知らない id は気にしない', () => {
    const cast = createCast(PUBLIC_STORY_IDS, { stories: ['komorebi', 'unknown'], members: [] })
    expect(cast.ids).toEqual(['girls-school'])
  })

  it('外した人物を飛ばして、次の相手が開く', () => {
    const { stories } = createCast(PUBLIC_STORY_IDS, {
      stories: [],
      members: [`komorebi/${second.id}`]
    })
    expect(stories.komorebi.members).not.toContain(second)
    expect(openMembers(stories.komorebi, [first.id])).toEqual([first, third])
    expect(stories['girls-school'].members).toEqual(STORIES['girls-school'].members)
  })

  it('全員を外したストーリーは、選べない', () => {
    const members = STORIES.komorebi.members.map(({ id }) => `komorebi/${id}`)
    expect(createCast(PUBLIC_STORY_IDS, { stories: [], members }).ids).toEqual(['girls-school'])
  })

  it('1 つも残らない指定は使わない', () => {
    const cast = createCast(PUBLIC_STORY_IDS, { stories: PUBLIC_STORY_IDS, members: [] })
    expect(cast.ids).toEqual(PUBLIC_STORY_IDS)
  })
})

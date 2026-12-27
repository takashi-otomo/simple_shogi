import { describe, expect, it } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { openMembers } from '../domain/record/storyProgress'
import { allMembersOpen, wantsAllOpen } from './openAllMembers'

describe('開発用の ?open=all', () => {
  it('開発用の画面でだけ使える', () => {
    expect(wantsAllOpen('?open=all', true)).toBe(true)
    expect(wantsAllOpen('?open=all', false)).toBe(false)
    expect(wantsAllOpen('?open=1', true)).toBe(false)
    expect(wantsAllOpen('', true)).toBe(false)
  })

  it('全員が開いている', () => {
    const story = STORIES.komorebi
    expect(openMembers(story, allMembersOpen.load()?.komorebi ?? [])).toEqual(story.members)
  })
})

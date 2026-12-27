import { describe, expect, it } from 'vitest'
import { STORIES, STORY_IDS } from './story'

describe('ストーリー', () => {
  it.each(STORY_IDS)(
    '%s: 人物はストーリーの id を持ち、id が重ならず、レベルの低い順に並ぶ',
    (id) => {
      const { members } = STORIES[id]
      expect(STORIES[id].id).toBe(id)
      expect(new Set(members.map((member) => member.story))).toEqual(new Set([id]))
      expect(new Set(members.map((member) => member.id)).size).toBe(members.length)
      const levels = members.map(({ level }) => level)
      expect(levels).toEqual([...levels].sort((a, b) => a - b))
    }
  )
})

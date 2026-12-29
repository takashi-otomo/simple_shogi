import { describe, expect, it } from 'vitest'
import type { StoryId } from './character'
import { PUBLIC_STORY_IDS, STORIES, STORY_IDS } from './story'
import { CPU_STYLES } from './style'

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

  it.each(STORY_IDS)('%s: 代表の 3 人がいて、12 の戦法がそろっている', (id) => {
    const { faces, members } = STORIES[id]
    expect(members.filter((member) => faces.includes(member.id))).toHaveLength(3)
    expect(new Set(members.flatMap(({ style }) => style ?? []))).toEqual(new Set(CPU_STYLES))
  })

  it('だれでも選べるのは、公開したストーリーだけ', () => {
    expect(PUBLIC_STORY_IDS).toEqual(['komorebi', 'girls-school'])
  })

  it('同じレベルでも、ストーリーが違えば別のクセで指す', () => {
    const habitAt4 = (id: StoryId) => STORIES[id].members.find(({ level }) => level === 4)?.style
    expect(habitAt4('komorebi')).toBe('bougin')
    expect(habitAt4('girls-school')).toBe('yagura')
  })
})

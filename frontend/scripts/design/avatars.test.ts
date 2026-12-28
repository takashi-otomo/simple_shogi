import { describe, expect, it } from 'vitest'
import { STORIES, STORY_IDS } from '../../src/domain/cpu/story'
import { FACE_CROPS, FULL_CROPS, sourceOf, storiesToCut } from './avatars'

describe('人物の絵の切り出し', () => {
  it('指定したストーリーだけを切り出す。指定がなければ全部', () => {
    expect(storiesToCut([])).toEqual(STORY_IDS)
    expect(storiesToCut(['apartment'])).toEqual(['apartment'])
    expect(() => storiesToCut(['nowhere'])).toThrow('知らないストーリー: nowhere')
  })

  it('元の絵は、ストーリーごとの場所から読む', () => {
    expect(sourceOf('komorebi', 'ginta')).toBe('design/characters/ginta/bust.webp')
    expect(sourceOf('apartment', 'yoriko')).toBe('design/stories/apartment/yoriko/bust.webp')
  })

  it.each(STORY_IDS)('%s: 範囲を書いた人物は、みなそのストーリーにいる', (story) => {
    const ids = STORIES[story].members.map(({ id }) => id)
    expect(ids).toEqual(expect.arrayContaining(Object.keys(FACE_CROPS[story])))
  })

  it.each(['girls-school', 'apartment'] as const)(
    '%s: 写真は、写っている範囲の中だけを切り出す',
    (story) => {
      for (const [left, top, size] of [FULL_CROPS[story], ...Object.values(FACE_CROPS[story])]) {
        expect(Math.min(left, top)).toBeGreaterThanOrEqual(0)
        expect(Math.max(left, top) + size).toBeLessThanOrEqual(1024)
      }
    }
  )
})

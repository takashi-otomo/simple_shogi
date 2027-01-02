import { describe, expect, it } from 'vitest'
import { storyRoot, withSources } from './story-root'

const STORY = { komorebi: { id: 'komorebi' }, apartment: { id: 'apartment' } } as const
const both = [STORY.komorebi, STORY.apartment]

describe('資料の置き場所', () => {
  it('場所を渡すと、そこを読む', () => {
    expect(storyRoot('/tmp/story')).toBe('/tmp/story/')
  })

  it('準備中のストーリーは、資料がなければ飛ばす', () => {
    expect(withSources(both, ({ id }) => id === 'komorebi', '')).toEqual([STORY.komorebi])
  })

  it('公開しているストーリーの資料がこのリポジトリになければ、止める', () => {
    expect(() => withSources(both, ({ id }) => id === 'apartment', '')).toThrow(
      '資料がない: komorebi'
    )
  })

  it('別の場所を渡したときは、そこにあるストーリーだけを調べる。1 つもなければ止める', () => {
    expect(withSources(both, ({ id }) => id === 'apartment', '/tmp/story')).toEqual([
      STORY.apartment
    ])
    expect(() => withSources(both, () => false, '/tmp/story')).toThrow('資料が 1 つもない')
  })
})

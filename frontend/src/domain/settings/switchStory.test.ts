import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, normalizeSettings, switchStory } from './settings'

const choose = (cpu: string, sente = 'random', gote = 'random') => ({
  ...DEFAULT_SETTINGS,
  cpu: { ...DEFAULT_SETTINGS.cpu, character: cpu, humanName: 'たろう' },
  watch: {
    ...DEFAULT_SETTINGS.watch,
    sente: { ...DEFAULT_SETTINGS.watch.sente, character: sente },
    gote: { ...DEFAULT_SETTINGS.watch.gote, character: gote }
  }
})

describe('switchStory', () => {
  it('はじめて選ぶストーリーでは、対局は次の相手、観戦はおまかせになる', () => {
    const settings = switchStory(choose('ginta', 'furiko', 'ginta'), 'girls-school')
    expect(settings.story).toBe('girls-school')
    expect(settings.cpu).toMatchObject({ character: 'next', humanName: 'たろう' })
    expect(settings.watch).toMatchObject({
      sente: { character: 'random' },
      gote: { character: 'random' }
    })
  })

  it('戻すと、前に選んでいた人物に戻る', () => {
    const before = choose('ginta', 'furiko', 'ginta')
    const back = switchStory(switchStory(before, 'girls-school'), 'komorebi')
    expect(back.cpu).toEqual(before.cpu)
    expect(back.watch).toEqual(before.watch)
  })

  it('同じストーリーを選んでも、何も変わらない', () => {
    const settings = choose('ginta')
    expect(switchStory(settings, 'komorebi')).toBe(settings)
  })

  it('選んでいないストーリーの人物も、保存して読み直せる。いなくなった人物は次の相手にする', () => {
    const settings = switchStory(choose('ginta', 'furiko'), 'girls-school')
    const saved = JSON.parse(JSON.stringify(settings))
    expect(normalizeSettings(saved)).toEqual(settings)
    saved.otherStories.komorebi.cpu = 'nobody'
    saved.otherStories.unknown = { cpu: 'x' }
    expect(normalizeSettings(saved).otherStories).toEqual({
      komorebi: { cpu: 'next', practice: 'random', sente: 'furiko', gote: 'random' }
    })
  })
})

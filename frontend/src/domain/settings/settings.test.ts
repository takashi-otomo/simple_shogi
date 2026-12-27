import { describe, expect, it } from 'vitest'
import {
  BYOYOMI_OPTIONS,
  DEFAULT_SETTINGS,
  MAIN_TIME_OPTIONS,
  displayName,
  normalizeSettings
} from './settings'

describe('選べる値', () => {
  it('持ち時間と秒読みの選択肢', () => {
    expect(MAIN_TIME_OPTIONS).toEqual([0, 300, 600, 900, 1800, 3600])
    expect(BYOYOMI_OPTIONS).toEqual([0, 10, 30, 60])
  })
})

describe('displayName', () => {
  it('空や空白だけなら先手・後手', () => {
    const names = { sente: '', gote: '  ' }
    expect(displayName(names, 'sente')).toBe('先手')
    expect(displayName(names, 'gote')).toBe('後手')
  })
  it('名前があればその名前', () => {
    expect(displayName({ sente: '山田', gote: '' }, 'sente')).toBe('山田')
  })
})

describe('normalizeSettings', () => {
  it('値が無ければ既定値', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
  })

  it('選べない秒数は 0 にし、名前は前後の空白を除いて 20 文字までにする', () => {
    expect(
      normalizeSettings({
        players: { sente: `  ${'あ'.repeat(25)}  `, gote: 5 },
        timeControl: { mainSeconds: 123, byoyomiSeconds: 30 }
      })
    ).toEqual({
      ...DEFAULT_SETTINGS,
      players: { sente: 'あ'.repeat(20), gote: '' },
      timeControl: { mainSeconds: 0, byoyomiSeconds: 30 }
    })
  })
})

describe('考慮時間と計り方の設定', () => {
  const timeOf = (timeControl: unknown) => normalizeSettings({ timeControl }).timeControl

  it('選べる値はそのまま残す', () => {
    const time = {
      mainSeconds: 600,
      byoyomiSeconds: 30,
      considerationCount: 10,
      counting: 'stopwatch'
    }
    expect(timeOf(time)).toEqual(time)
  })

  it('前の設定には無いので、省いたまま読む', () => {
    const time = { mainSeconds: 600, byoyomiSeconds: 30 }
    expect(timeOf(time)).toStrictEqual(time)
  })

  it('秒読みが無いとき・選べない値のときは、考慮時間を外す', () => {
    const none = { mainSeconds: 600, byoyomiSeconds: 0 }
    expect(timeOf({ ...none, considerationCount: 5 })).toStrictEqual(none)
    const byoyomi = { mainSeconds: 600, byoyomiSeconds: 30 }
    expect(timeOf({ ...byoyomi, considerationCount: 4, counting: 'other' })).toStrictEqual(byoyomi)
  })
})

describe('観戦の設定', () => {
  it('前の保存データには無いので、既定の内容にする', () => {
    expect(normalizeSettings({ opponent: 'cpu' }).watch).toEqual({
      sente: { level: 3, character: 'random' },
      gote: { level: 3, character: 'random' },
      speed: 'normal'
    })
  })

  it('選んだ内容はそのまま読み、選べない値は既定にする', () => {
    const watch = {
      sente: { level: 10, character: 'yagura' },
      gote: { level: 1, character: 'ginta' },
      speed: 'fast'
    }
    expect(normalizeSettings({ opponent: 'watch', watch })).toMatchObject({
      opponent: 'watch',
      watch
    })
    expect(
      normalizeSettings({ watch: { sente: { level: 21 }, gote: 5, speed: 'x' } }).watch
    ).toEqual(DEFAULT_SETTINGS.watch)
  })
})

describe('CPU の人物', () => {
  const characterOf = (cpu: object) => normalizeSettings({ cpu }).cpu

  it('人物を選べるようになる前の設定は、戦法の人物に読み替え、レベルはそのままにする', () => {
    expect(characterOf({ level: 3, style: 'ibisha-anaguma' })).toMatchObject({
      level: 3,
      character: 'kumakichi'
    })
    expect(characterOf({ style: 'random' }).character).toBe('random')
    expect(
      normalizeSettings({ watch: { gote: { level: 2, style: 'shikenbisha' } } }).watch.gote
    ).toEqual({ level: 2, character: 'furiko' })
  })

  it('保存した人物を読む。いない人物は「おまかせ」にする', () => {
    expect(characterOf({ character: 'yagura', style: 'bougin' }).character).toBe('yagura')
    expect(characterOf({ character: 'nobody' }).character).toBe('random')
  })

  it('ストーリーがない保存データと、知らないストーリーは「こもれび町」で読む', () => {
    expect(normalizeSettings({}).story).toBe('komorebi')
    const cpu = { level: 4, character: 'ginta' }
    expect(normalizeSettings({ story: 'nowhere', cpu })).toMatchObject({ story: 'komorebi', cpu })
  })
})

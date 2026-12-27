import { describe, expect, it } from 'vitest'
import {
  BYOYOMI_OPTIONS,
  DEFAULT_SETTINGS,
  MAIN_TIME_OPTIONS,
  displayName,
  normalizeSettings,
  settleStyles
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
      sente: { level: 3, character: 'random', style: 'random' },
      gote: { level: 3, character: 'random', style: 'random' },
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
    ).toEqual({ level: 2, character: 'furiko', style: 'random' })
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

describe('対局のしかた（#392）', () => {
  const cpu = { level: 9, character: 'ginta' }

  it('初めてなら「ストーリー」の「おまかせ」。自由対戦は、レベル 3・おまかせ・平手から', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({
      mode: 'story',
      handicap: null,
      cpu: { character: 'random', level: 3, style: 'random' }
    })
  })

  it('前の設定が CPU との駒落ちなら、レベルと手合割を残して自由対戦にする', () => {
    const old = { opponent: 'cpu', handicap: 'two', cpu: { ...cpu, handicapSide: 'human' } }
    expect(normalizeSettings(old)).toMatchObject({
      mode: 'free',
      handicap: 'two',
      cpu: { level: 9, style: 'random', handicapSide: 'human' }
    })
  })

  it('前の設定が平手・人との対局・観戦なら、人物を残してストーリーにする', () => {
    expect(normalizeSettings({ opponent: 'cpu', cpu })).toMatchObject({ mode: 'story', cpu })
    for (const opponent of ['human', 'watch']) {
      expect(normalizeSettings({ opponent, handicap: 'two', cpu }).mode).toBe('story')
    }
  })

  it('保存した「対局のしかた」と戦法を読む。知らない値は既定にする', () => {
    const saved = { mode: 'free', cpu: { level: 4, style: 'yagura' } }
    expect(normalizeSettings(saved)).toMatchObject(saved)
    expect(normalizeSettings({ mode: 'x', cpu: { level: 4, style: 'x' } })).toMatchObject({
      mode: 'story',
      cpu: { style: 'random' }
    })
  })

  it('使えない戦法は「おまかせ」に戻す。使えるなら、同じ設定を返す', () => {
    const settings = normalizeSettings({ mode: 'free', cpu: { level: 4, style: 'yagura' } })
    expect(settleStyles(settings)).toBe(settings)
    const styleOf = (change: object) =>
      settleStyles({ ...settings, ...change, cpu: { ...settings.cpu, ...change } }).cpu.style
    expect(styleOf({ level: 3 })).toBe('random')
    // 角がないと矢倉を指せない。角を落とすのが人なら、CPU は指せる
    expect(styleOf({ handicap: 'bishop' })).toBe('random')
    expect(styleOf({ handicap: 'bishop', handicapSide: 'human' })).toBe('yagura')
  })

  it('観戦の戦法は、対局の手合割に関係なく残し、レベルだけで決める', () => {
    const watch = { sente: { level: 4, style: 'yagura' }, gote: { level: 3, style: 'yagura' } }
    expect(normalizeSettings({ mode: 'free', handicap: 'ten', watch }).watch).toMatchObject({
      sente: { style: 'yagura' },
      gote: { style: 'random' }
    })
  })
})

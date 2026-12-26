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

import { beforeEach, describe, expect, it } from 'vitest'
import {
  BYOYOMI_OPTIONS,
  DEFAULT_SETTINGS,
  MAIN_TIME_OPTIONS,
  SETTINGS_STORAGE_KEY,
  displayName,
  formatByoyomi,
  formatMainTime,
  loadSettings,
  saveSettings
} from './settings'

beforeEach(() => localStorage.clear())

describe('選べる値と文言', () => {
  it('持ち時間と秒読みの選択肢', () => {
    expect(MAIN_TIME_OPTIONS).toEqual([0, 300, 600, 900, 1800, 3600])
    expect(BYOYOMI_OPTIONS).toEqual([0, 10, 30, 60])
  })

  it.each([
    [0, 'なし'],
    [300, '5分'],
    [1800, '30分'],
    [3600, '1時間']
  ])('持ち時間 %i 秒は %s', (s, text) => expect(formatMainTime(s)).toBe(text))

  it.each([
    [0, 'なし'],
    [10, '10秒'],
    [60, '60秒']
  ])('秒読み %i 秒は %s', (s, text) => expect(formatByoyomi(s)).toBe(text))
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

describe('loadSettings / saveSettings', () => {
  it('保存がなければ既定値', () => {
    expect(loadSettings(localStorage)).toEqual(DEFAULT_SETTINGS)
  })

  it('保存して読み出せる', () => {
    const settings = {
      players: { sente: '山田', gote: '佐藤' },
      timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
    }
    saveSettings(settings, localStorage)
    expect(localStorage.getItem(SETTINGS_STORAGE_KEY)).not.toBeNull()
    expect(loadSettings(localStorage)).toEqual(settings)
  })

  it('壊れた JSON は既定値', () => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, '{oops')
    expect(loadSettings(localStorage)).toEqual(DEFAULT_SETTINGS)
  })

  it('欠けや型違いは既定値で補う', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ players: { sente: 5 }, timeControl: { mainSeconds: 600 } })
    )
    expect(loadSettings(localStorage)).toEqual({
      players: { sente: '', gote: '' },
      timeControl: { mainSeconds: 600, byoyomiSeconds: 0 }
    })
  })

  it('選択肢にない秒数は 0 にする', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ timeControl: { mainSeconds: 123, byoyomiSeconds: -1 } })
    )
    expect(loadSettings(localStorage).timeControl).toEqual({ mainSeconds: 0, byoyomiSeconds: 0 })
  })

  it('名前は前後の空白を除き 20 文字までにする', () => {
    saveSettings(
      {
        players: { sente: `  ${'あ'.repeat(25)}  `, gote: ' 佐藤 ' },
        timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
      },
      localStorage
    )
    const loaded = loadSettings(localStorage)
    expect(loaded.players.sente).toBe('あ'.repeat(20))
    expect(loaded.players.gote).toBe('佐藤')
  })

  it('storage が例外を投げても既定値を返し、保存は黙って失敗する', () => {
    const broken = {
      getItem: () => {
        throw new Error('x')
      },
      setItem: () => {
        throw new Error('x')
      }
    } as unknown as Storage
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS)
    expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow()
  })
})

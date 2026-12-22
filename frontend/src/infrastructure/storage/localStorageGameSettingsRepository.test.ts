import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../../domain/settings/settings'
import type { GameSettings } from '../../domain/settings/types'
import {
  SETTINGS_STORAGE_KEY,
  createLocalStorageGameSettingsRepository as repository
} from './localStorageGameSettingsRepository'

const loadSettings = (storage?: Storage) => repository(storage).load()
const saveSettings = (settings: GameSettings, storage?: Storage) =>
  repository(storage).save(settings)

beforeEach(() => localStorage.clear())

it('保存キー', () => {
  expect(SETTINGS_STORAGE_KEY).toBe('shogi_game_settings_v1')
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

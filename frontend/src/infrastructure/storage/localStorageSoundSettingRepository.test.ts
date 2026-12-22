import { afterEach, describe, expect, it } from 'vitest'
import {
  SOUND_STORAGE_KEY,
  createLocalStorageSoundSettingRepository as repository
} from './localStorageSoundSettingRepository'

const loadSoundEnabled = () => repository().load()
const saveSoundEnabled = (enabled: boolean) => repository().save(enabled)

afterEach(() => localStorage.clear())

describe('音の設定の保存', () => {
  it('何も保存していなければ音あり', () => {
    expect(loadSoundEnabled()).toBe(true)
  })
  it('保存した値を復元する', () => {
    saveSoundEnabled(false)
    expect(localStorage.getItem(SOUND_STORAGE_KEY)).toBe('false')
    expect(loadSoundEnabled()).toBe(false)
    saveSoundEnabled(true)
    expect(loadSoundEnabled()).toBe(true)
  })
  it('保存キーと値の形', () => {
    expect(SOUND_STORAGE_KEY).toBe('shogi_sound_v1')
    saveSoundEnabled(true)
    expect(localStorage.getItem('shogi_sound_v1')).toBe('true')
  })

  it('読み書きできない環境では音ありとし、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBe(true)
    expect(() => repository(broken).save(false)).not.toThrow()
  })
})

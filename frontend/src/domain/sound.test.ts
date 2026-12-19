import { afterEach, describe, expect, it } from 'vitest'
import { loadSoundEnabled, saveSoundEnabled, SOUND_STORAGE_KEY } from './sound'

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
})

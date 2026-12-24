import { afterEach, describe, expect, it } from 'vitest'
import {
  ATTACK_DISPLAY_STORAGE_KEY,
  createLocalStorageAttackDisplaySettingRepository as repository
} from './localStorageAttackDisplaySettingRepository'

afterEach(() => localStorage.clear())

describe('利きの表示の設定の保存', () => {
  it('何も保存していなければ表示しない', () => {
    expect(repository().load()).toBe(false)
  })

  it('保存した値を復元する', () => {
    expect(ATTACK_DISPLAY_STORAGE_KEY).toBe('shogi_attack_display_v1')
    repository().save(true)
    expect(localStorage.getItem('shogi_attack_display_v1')).toBe('true')
    expect(repository().load()).toBe(true)
    repository().save(false)
    expect(repository().load()).toBe(false)
  })

  it('読み書きできない環境では表示せず、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBe(false)
    expect(() => repository(broken).save(true)).not.toThrow()
  })
})

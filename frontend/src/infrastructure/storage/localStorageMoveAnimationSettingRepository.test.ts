import { afterEach, describe, expect, it } from 'vitest'
import { createLocalStorageMoveAnimationSettingRepository as repository } from './localStorageMoveAnimationSettingRepository'

afterEach(() => localStorage.clear())

describe('駒の動きの設定の保存', () => {
  it('何も保存していなければ動かす', () => {
    expect(repository().load()).toBe(true)
  })

  it('保存した値を復元する', () => {
    repository().save(false)
    expect(localStorage.getItem('shogi_move_animation_v1')).toBe('false')
    expect(repository().load()).toBe(false)
    repository().save(true)
    expect(repository().load()).toBe(true)
  })

  it('読み書きできない環境では動かし、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBe(true)
    expect(() => repository(broken).save(false)).not.toThrow()
  })
})

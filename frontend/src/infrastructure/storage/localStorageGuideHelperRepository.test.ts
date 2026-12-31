import { afterEach, describe, expect, it } from 'vitest'
import {
  GUIDE_HELPER_STORAGE_KEY,
  createLocalStorageGuideHelperRepository as repository
} from './localStorageGuideHelperRepository'

afterEach(() => localStorage.clear())

describe('遊び方の案内役の保存', () => {
  it('何も保存していないときと、知らない値のときは、イトハ', () => {
    expect(repository().load()).toBe('itoha')
    localStorage.setItem(GUIDE_HELPER_STORAGE_KEY, 'someone')
    expect(repository().load()).toBe('itoha')
  })
  it('選んだ案内役を復元する', () => {
    repository().save('kyoko')
    expect(localStorage.getItem('shogi_guide_helper_v1')).toBe('kyoko')
    expect(repository().load()).toBe('kyoko')
  })
  it('読み書きできない環境ではイトハとし、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBe('itoha')
    expect(() => repository(broken).save('kyoko')).not.toThrow()
  })
})

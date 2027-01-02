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
  it('休ませているかを復元する。保存がないときは、休ませない', () => {
    expect(repository().loadResting()).toBe(false)
    repository().saveResting(true)
    expect(localStorage.getItem('shogi_guide_helper_resting_v1')).toBe('true')
    expect(repository().loadResting()).toBe(true)
    repository().saveResting(false)
    expect(repository().loadResting()).toBe(false)
  })
  it('文字の速さを復元する。保存がないときと、知らない値のときは、ふつう', () => {
    expect(repository().loadSpeed()).toBe('normal')
    repository().saveSpeed('instant')
    expect(localStorage.getItem('shogi_guide_speed_v1')).toBe('instant')
    expect(repository().loadSpeed()).toBe('instant')
    localStorage.setItem('shogi_guide_speed_v1', 'warp')
    expect(repository().loadSpeed()).toBe('normal')
  })
  it('読み書きできない環境ではイトハとし、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBe('itoha')
    expect(() => repository(broken).save('kyoko')).not.toThrow()
    expect(repository(broken).loadResting()).toBe(false)
    expect(() => repository(broken).saveResting(true)).not.toThrow()
    expect(repository(broken).loadSpeed()).toBe('normal')
    expect(() => repository(broken).saveSpeed('fast')).not.toThrow()
  })
})

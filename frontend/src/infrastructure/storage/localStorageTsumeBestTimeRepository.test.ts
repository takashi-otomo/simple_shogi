import { describe, expect, it } from 'vitest'
import {
  TSUME_BEST_TIMES_STORAGE_KEY as KEY,
  createLocalStorageTsumeBestTimeRepository as repository
} from './localStorageTsumeBestTimeRepository'

describe('localStorageTsumeBestTimeRepository', () => {
  it('保存キー', () => {
    expect(KEY).toBe('shogi_tsume_best_times_v1')
  })

  it('保存がなければ空で、保存したものを読み出せる', () => {
    expect(repository(localStorage).load()).toEqual({})
    repository(localStorage).save({ 'one-move-01': 3400 })
    expect(repository(localStorage).load()).toEqual({ 'one-move-01': 3400 })
  })

  it.each(['{oops', 'null', '[1]', '"x"'])('壊れた値 %s は空にする', (raw) => {
    localStorage.setItem(KEY, raw)
    expect(repository(localStorage).load()).toEqual({})
  })

  it('時間として正しくない値だけを捨てる', () => {
    localStorage.setItem(KEY, JSON.stringify({ a: 100, b: -1, c: '5', d: null }))
    expect(repository(localStorage).load()).toEqual({ a: 100 })
  })

  it('storage が例外を投げても、空を返し、保存は黙って失敗する', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toEqual({})
    expect(() => repository(broken).save({ a: 1 })).not.toThrow()
  })
})

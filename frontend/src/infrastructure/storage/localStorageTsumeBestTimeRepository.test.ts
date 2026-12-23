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
    repository(localStorage).save({ 'one-move-01': { ms: 3400, hints: 1 } })
    expect(repository(localStorage).load()).toEqual({ 'one-move-01': { ms: 3400, hints: 1 } })
  })

  it('ヒントができる前に保存した時間は、ヒントなしとして読む', () => {
    localStorage.setItem(KEY, JSON.stringify({ a: 3400 }))
    expect(repository(localStorage).load()).toEqual({ a: { ms: 3400, hints: 0 } })
  })

  it.each(['{oops', 'null', '[1]', '"x"'])('壊れた値 %s は空にする', (raw) => {
    localStorage.setItem(KEY, raw)
    expect(repository(localStorage).load()).toEqual({})
  })

  it('時間として正しくない値だけを捨てる', () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        a: 100,
        b: -1,
        c: '5',
        d: null,
        e: { ms: -1, hints: 0 },
        f: { hints: 1 },
        g: { ms: 200, hints: 'x' }
      })
    )
    // 時間が読めれば残す。ヒントの数だけが壊れていたら 0 とする
    expect(repository(localStorage).load()).toEqual({
      a: { ms: 100, hints: 0 },
      g: { ms: 200, hints: 0 }
    })
  })

  it('storage が例外を投げても、空を返し、保存は黙って失敗する', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toEqual({})
    expect(() => repository(broken).save({ a: { ms: 1, hints: 0 } })).not.toThrow()
  })
})

import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../../test/memoryStorage'
import {
  createLocalStorageInboxRepository as repository,
  INBOX_STORAGE_KEY
} from './localStorageInboxRepository'

describe('通知の既読の保存', () => {
  it('まだ保存していないとき・壊れているときは null', () => {
    const storage = memoryStorage()
    expect(repository(storage).load()).toBeNull()
    for (const broken of ['{', '[]', 'null', '3']) {
      storage.setItem(INBOX_STORAGE_KEY, broken)
      expect(repository(storage).load()).toBeNull()
    }
  })

  it('保存したものを復元し、形の違う項目は捨てる', () => {
    const storage = memoryStorage()
    const memory = {
      a: { at: null, read: true },
      b: { at: '2027-01-01T00:00:00.000Z', read: false }
    }
    repository(storage).save(memory)
    expect(repository(storage).load()).toEqual(memory)
    storage.setItem(
      INBOX_STORAGE_KEY,
      JSON.stringify({ ...memory, c: 1, d: { at: 3, read: true } })
    )
    expect(repository(storage).load()).toEqual(memory)
  })

  it('読み書きできない環境でも、例外を投げない', () => {
    const fail = () => {
      throw new Error('x')
    }
    const broken = { getItem: fail, setItem: fail } as unknown as Storage
    expect(repository(broken).load()).toBeNull()
    expect(() => repository(broken).save({})).not.toThrow()
  })
})

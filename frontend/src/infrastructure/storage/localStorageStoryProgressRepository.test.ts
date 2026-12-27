import { describe, expect, it } from 'vitest'
import { memoryStorage } from '../../test/memoryStorage'
import {
  createLocalStorageStoryProgressRepository,
  STORY_PROGRESS_STORAGE_KEY
} from './localStorageStoryProgressRepository'

const stored = (raw: string) => {
  const storage = memoryStorage()
  storage.setItem(STORY_PROGRESS_STORAGE_KEY, raw)
  return createLocalStorageStoryProgressRepository(storage)
}

describe('createLocalStorageStoryProgressRepository', () => {
  it('まだ保存が無いときは null', () => {
    expect(createLocalStorageStoryProgressRepository(memoryStorage()).load()).toBeNull()
  })

  it('保存したものを読める', () => {
    const repository = createLocalStorageStoryProgressRepository(memoryStorage())
    repository.save({ komorebi: ['fuuta', 'nodoka'] })
    expect(repository.load()).toEqual({ komorebi: ['fuuta', 'nodoka'] })
  })

  it('壊れた保存データは null', () => {
    for (const raw of ['{', '[]', 'null', '1']) expect(stored(raw).load()).toBeNull()
  })

  it('知らないストーリーと、形の違う項目だけを捨てる', () => {
    expect(stored('{"komorebi":["fuuta",1],"unknown":["x"]}').load()).toEqual({
      komorebi: ['fuuta']
    })
    expect(stored('{"komorebi":true}').load()).toEqual({})
  })
})

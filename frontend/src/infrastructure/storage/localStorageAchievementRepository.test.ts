import { describe, expect, it } from 'vitest'
import { emptyProgress } from '../../domain/record/achievements'
import type { AchievementProgress } from '../../domain/record/types'
import { memoryStorage } from '../../test/memoryStorage'
import {
  ACHIEVEMENTS_STORAGE_KEY,
  createLocalStorageAchievementRepository
} from './localStorageAchievementRepository'

const progress: AchievementProgress = {
  achieved: { 'win-level-1': { achievedAt: '2026-12-26T00:00:00.000Z', usedUndo: true } },
  styleWins: { bougin: { usedUndo: false } }
}

const stored = (raw: string) => {
  const storage = memoryStorage()
  storage.setItem(ACHIEVEMENTS_STORAGE_KEY, raw)
  return createLocalStorageAchievementRepository(storage)
}

describe('createLocalStorageAchievementRepository', () => {
  it('まだ保存が無いときは null', () => {
    expect(createLocalStorageAchievementRepository(memoryStorage()).load()).toBeNull()
  })

  it('保存したものを読める', () => {
    const repository = createLocalStorageAchievementRepository(memoryStorage())
    repository.save(progress)
    expect(repository.load()).toEqual(progress)
  })

  it('壊れた保存データは捨てて、空から始める', () => {
    for (const raw of ['{', '[]', 'null', '1', '{"achieved":[],"styleWins":1}']) {
      expect(stored(raw).load()).toEqual(emptyProgress)
    }
  })

  it('形の違う項目だけを捨てる', () => {
    const raw = JSON.stringify({
      achieved: { ...progress.achieved, unknown: {}, 'tsume-10': { achievedAt: 1 } },
      styleWins: { ...progress.styleWins, unknown: { usedUndo: true }, yagura: true }
    })
    expect(stored(raw).load()).toEqual(progress)
  })
})

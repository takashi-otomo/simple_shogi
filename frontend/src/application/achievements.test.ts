import { describe, expect, it } from 'vitest'
import { createLocalStorageAchievementRepository } from '../infrastructure/storage/localStorageAchievementRepository'
import { createLocalStorageGameRecordRepository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { memoryStorage } from '../test/memoryStorage'
import { cpuRecord } from '../test/records'
import { awardGame, awardTsume, loadAchievements } from './achievements'

const setup = () => {
  const storage = memoryStorage()
  return {
    achievements: createLocalStorageAchievementRepository(storage),
    records: createLocalStorageGameRecordRepository(storage),
    tsumeBestTimes: { load: () => ({}), save: () => {} },
    clock: { now: () => new Date('2026-12-26T12:00:00.000Z') }
  }
}

describe('loadAchievements', () => {
  it('保存がまだ無ければ、履歴から一度だけさかのぼって保存する', () => {
    const services = setup()
    services.records.add(cpuRecord({ level: 2 }))
    expect(Object.keys(loadAchievements(services).achieved)).toEqual(['win-level-2'])
    services.records.add(cpuRecord({ level: 5 }))
    expect(Object.keys(loadAchievements(services).achieved)).toEqual(['win-level-2'])
  })

  it('履歴を消しても、達成は残る', () => {
    const services = setup()
    services.records.add(cpuRecord())
    loadAchievements(services)
    services.records.clear()
    expect(loadAchievements(services).achieved['win-level-1']).toBeDefined()
  })
})

describe('awardGame・awardTsume', () => {
  it('新しく達成した id を返し、保存する', () => {
    const { achievements } = setup()
    expect(awardGame(achievements, cpuRecord())).toEqual(['win-level-1'])
    expect(awardGame(achievements, cpuRecord())).toEqual([])
    expect(awardTsume(achievements, 10, new Date())).toEqual(['tsume-10'])
    expect(Object.keys(achievements.load()!.achieved)).toEqual(['win-level-1', 'tsume-10'])
  })
})

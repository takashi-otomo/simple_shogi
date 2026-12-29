import { describe, expect, it, vi } from 'vitest'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import { createLocalStorageGameRecordRepository } from '../infrastructure/storage/localStorageGameRecordRepository'
import { memoryStorage } from '../test/memoryStorage'
import { prepareScenario } from './prepareScenario'
import { SCENARIOS, TIMED_SETTINGS } from './scenarios'

function repositories() {
  const records = {
    ...createLocalStorageGameRecordRepository(memoryStorage())
  } satisfies GameRecordRepository
  const settings = { load: vi.fn(), save: vi.fn() } satisfies GameSettingsRepository
  const storyProgress = {
    load: vi.fn(),
    save: vi.fn(),
    loadBadges: vi.fn(() => ({})),
    saveBadges: vi.fn()
  } satisfies StoryProgressRepository
  return { records, settings, storyProgress }
}

describe('prepareScenario', () => {
  it('シナリオの対局を返す', () => {
    expect(prepareScenario('playing', repositories())).toEqual(SCENARIOS.playing().session)
  })

  it('見本の履歴があるシナリオは、保存した履歴を見本に置き換える', () => {
    const repos = repositories()
    prepareScenario('history', repos)
    expect(repos.records.load()).toEqual(SCENARIOS.history().history)
  })

  it('ストーリーの進みは、持っているシナリオだけが保存する', () => {
    const repos = repositories()
    prepareScenario('playing', repos)
    expect(repos.storyProgress.save).not.toHaveBeenCalled()
    prepareScenario('cpu-settings', repos)
    expect(repos.storyProgress.save).toHaveBeenCalledWith(SCENARIOS['cpu-settings']().wins)
  })

  it('履歴のないシナリオでは、手元の履歴を消さない', () => {
    const repos = repositories()
    const mine = SCENARIOS.history().history.slice(0, 1)
    repos.records.replaceAll(mine)
    prepareScenario('playing', repos)
    expect(repos.records.load()).toEqual(mine)
  })

  it('設定を持つシナリオだけ、設定を保存する', () => {
    const repos = repositories()
    prepareScenario('playing', repos)
    expect(repos.settings.save).not.toHaveBeenCalled()
    prepareScenario('timed', repos)
    expect(repos.settings.save).toHaveBeenCalledExactlyOnceWith(TIMED_SETTINGS)
  })
})

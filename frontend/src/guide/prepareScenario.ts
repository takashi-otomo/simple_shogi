import type { GameSession } from '../application/gameSession'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import { buildScenario } from './scenarios'
import type { GuideScenario } from './types'

/** シナリオの対局を作り、見本の履歴・設定・ストーリーの進みを保存する。App が保存を読み込む前に呼ぶ */
export function prepareScenario(
  name: GuideScenario,
  {
    records,
    settings,
    storyProgress
  }: {
    records: GameRecordRepository
    settings: GameSettingsRepository
    storyProgress: StoryProgressRepository
  }
): GameSession {
  const scenario = buildScenario(name)
  // 履歴を持たないシナリオでは、手元の記録を消さないように書き込まない
  if (scenario.history.length > 0) records.replaceAll(scenario.history)
  if (scenario.settings) settings.save(scenario.settings)
  if (scenario.wins) storyProgress.save(scenario.wins)
  return scenario.session
}

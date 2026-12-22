import type { GameSession } from '../application/gameSession'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import { buildScenario } from './scenarios'
import type { GuideScenario } from './types'

/** シナリオの対局を作り、見本の履歴と設定を保存する。App が保存を読み込む前に呼ぶ */
export function prepareScenario(
  name: GuideScenario,
  { records, settings }: { records: GameRecordRepository; settings: GameSettingsRepository }
): GameSession {
  const scenario = buildScenario(name)
  // 履歴を持たないシナリオでは、手元の記録を消さないように書き込まない
  if (scenario.history.length > 0) records.replaceAll(scenario.history)
  if (scenario.settings) settings.save(scenario.settings)
  return scenario.session
}

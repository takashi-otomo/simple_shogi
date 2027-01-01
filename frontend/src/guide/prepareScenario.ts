import type { GameSession } from '../application/gameSession'
import type { InboxRepository } from '../application/ports/inbox'
import { PUBLIC_STORY_IDS } from '../domain/cpu/story'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import { unlockPrefix } from '../domain/record/unlocks'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import { releaseId } from '../presentation/inboxText'
import { RELEASES } from '../presentation/releaseNotes'
import { buildScenario } from './scenarios'
import type { GuideScenario } from './types'

/** シナリオの対局を作り、見本の履歴・設定・ストーリーの進みを保存する。App が保存を読み込む前に呼ぶ */
export function prepareScenario(
  name: GuideScenario,
  {
    records,
    settings,
    storyProgress,
    inbox
  }: {
    records: GameRecordRepository
    settings: GameSettingsRepository
    storyProgress: StoryProgressRepository
    inbox: InboxRepository
  }
): GameSession {
  const scenario = buildScenario(name)
  // 履歴を持たないシナリオでは、手元の記録を消さないように書き込まない
  if (scenario.history.length > 0) records.replaceAll(scenario.history)
  if (scenario.settings) settings.save(scenario.settings)
  if (scenario.wins) storyProgress.save(scenario.wins)
  // 版を上げるたびに画像と動画が変わらないよう、未読の印を写さない
  const seen = [
    releaseId(RELEASES[0]),
    ...PUBLIC_STORY_IDS.map((id) => `${unlockPrefix(id)}challenges`)
  ]
  inbox.save(Object.fromEntries(seen.map((id) => [id, { at: null, read: true }])))
  return scenario.session
}

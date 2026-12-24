import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import type { TsumeBestTimeRepository } from '../domain/tsume/tsumeBestTimeRepository'
import type { AttackDisplaySettingRepository } from './ports/attackDisplay'
import type { Clock } from './ports/clock'
import type { ClipboardWriter, TextFileSaver } from './ports/kifuOutput'
import type { SoundPlayer, SoundSettingRepository } from './ports/sound'

/** アプリが使う外部の機能。実装は src/composition/ で選ぶ */
export interface AppServices {
  records: GameRecordRepository
  settings: GameSettingsRepository
  tsumeBestTimes: TsumeBestTimeRepository
  soundPlayer: SoundPlayer
  soundSetting: SoundSettingRepository
  attackDisplay: AttackDisplaySettingRepository
  clock: Clock
  clipboard: ClipboardWriter
  fileSaver: TextFileSaver
}

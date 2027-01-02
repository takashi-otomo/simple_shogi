import type { AchievementRepository } from '../domain/record/achievementRepository'
import type { GameRecordRepository } from '../domain/record/gameRecordRepository'
import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import type { StoryId } from '../domain/cpu/character'
import type { GameSettingsRepository } from '../domain/settings/gameSettingsRepository'
import type { TsumeBestTimeRepository } from '../domain/tsume/tsumeBestTimeRepository'
import type { AttackDisplaySettingRepository } from './ports/attackDisplay'
import type { MoveAnimationSettingRepository } from './ports/moveAnimation'
import type { Clock } from './ports/clock'
import type { CpuPlayer } from './ports/cpuPlayer'
import type { InboxRepository } from './ports/inbox'
import type { InvitationSender } from './ports/invitationSender'
import type { ClipboardWriter, TextFileSaver } from './ports/kifuOutput'
import type { NoticeBoard } from './ports/noticeBoard'
import type { OnlineRooms } from './ports/onlineRooms'
import type { PositionAnalyst } from './ports/positionAnalyst'
import type { UsageReporter } from './ports/usage'
import type { StoryReferee } from './ports/storyReferee'
import type { TsumeTally } from './ports/tsumeTally'
import type { TermsReadingRepository } from './ports/termsReading'
import type { GuideHelperRepository } from './ports/guideHelper'
import type { SoundPlayer, SoundSettingRepository } from './ports/sound'

/** アプリが使う外部の機能。実装は src/composition/ で選ぶ */
export interface AppServices {
  records: GameRecordRepository
  achievements: AchievementRepository
  storyProgress: StoryProgressRepository
  /** ストーリーの勝ちを確かめるサーバー。サーバーのない版では null で、進みは端末だけで決める */
  referee: StoryReferee | null
  /** 選べるストーリー。準備中のものは、開発用の画面でだけ入れる */
  stories: readonly StoryId[]
  settings: GameSettingsRepository
  tsumeBestTimes: TsumeBestTimeRepository
  /** 詰将棋を解いた人数の合計を数える所。サーバーのない版では null */
  tsumeTally: TsumeTally | null
  soundPlayer: SoundPlayer
  soundSetting: SoundSettingRepository
  attackDisplay: AttackDisplaySettingRepository
  /** 「遊び方」の案内役 */
  guideHelper: GuideHelperRepository
  moveAnimation: MoveAnimationSettingRepository
  clock: Clock
  clipboard: ClipboardWriter
  fileSaver: TextFileSaver
  cpu: CpuPlayer
  analyst: PositionAnalyst
  usage: UsageReporter
  /** オンラインの対局。サーバーのない版では null */
  online: OnlineRooms | null
  /** 招待を、文と QR コードの画像で相手に渡す */
  invitations: InvitationSender
  /** 運営からのお知らせ。サーバーのない版では null */
  notices: NoticeBoard | null
  /** 通知の、届いた時刻と既読 */
  inbox: InboxRepository
  /** 読んだ規約の版。公開しない版では null で、読んでもらう画面を出さない */
  terms: TermsReadingRepository | null
  /** 0 以上 1 未満の乱数。振り駒に使う */
  random: () => number
}

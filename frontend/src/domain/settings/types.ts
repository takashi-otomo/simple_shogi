/** 対局の設定の型 */
import type { TimeControl } from '../clock/types'
import type { Challenge } from '../cpu/challenge'
import type { StoryId } from '../cpu/character'
import type { Handicap } from '../shogi/handicap'
import type { Player } from '../shogi/types'

/** 対局者名。空欄なら画面では「先手」「後手」と表示する */
export interface PlayerNames {
  readonly sente: string
  readonly gote: string
}

/** 人の手番の決め方。random は振り駒 */
export type SideChoice = Player | 'random'

/** CPU との対局のしかた。story は次の相手に挑み、free は勝った相手と手合割を選ぶ */
export type CpuMode = 'story' | 'free'

/** CPU 1 人分の選択 */
export interface CpuSelection {
  /**
   * ストーリーの人物の id。random は「おまかせ」で、対局を始めるたびに決める。
   * next は、まだ勝っていない次の相手
   */
  readonly character: string
}

/** CPU と対局するときの設定 */
export interface CpuSettings extends CpuSelection {
  /** 対 CPU 戦で選んだ、勝った相手の id。random は「おまかせ」 */
  readonly practice: string
  /** 人の手番。平手のときだけ使う */
  readonly side: SideChoice
  /** 駒を落とす側。駒落ちのときだけ使う */
  readonly handicapSide: 'cpu' | 'human'
  readonly humanName: string
}

/** 観戦で 1 手ごとに空ける間の長さ */
export type WatchSpeed = 'slow' | 'normal' | 'fast'

/** CPU どうしの対局を観戦するときの設定 */
export interface WatchSettings {
  readonly sente: CpuSelection
  readonly gote: CpuSelection
  readonly speed: WatchSpeed
}

/** 1 つのストーリーで選んだ人物の id */
export interface StoryChoice {
  readonly cpu: string
  readonly practice: string
  readonly sente: string
  readonly gote: string
}

/** 対局の設定（開始のダイアログで選び、ブラウザに保存する） */
export interface GameSettings {
  /** 相手。human は 1 台を 2 人で使う。watch は CPU どうしの対局の観戦 */
  readonly opponent: 'human' | 'cpu' | 'watch'
  /** CPU との対局のしかた。対局と観戦で共通 */
  readonly mode: CpuMode
  /** ストーリーの縛り。なければ null */
  readonly challenge: Challenge | null
  /** 駒落ち。平手なら null。人どうしと対 CPU 戦だけで使う */
  readonly handicap: Handicap | null
  readonly players: PlayerNames
  /** CPU の人物のストーリー。対局と観戦で共通 */
  readonly story: StoryId
  /** いま選んでいないストーリーで、前に選んだ人物。戻したときに使う */
  readonly otherStories: Readonly<Partial<Record<StoryId, StoryChoice>>>
  readonly cpu: CpuSettings
  readonly watch: WatchSettings
  readonly timeControl: TimeControl
}

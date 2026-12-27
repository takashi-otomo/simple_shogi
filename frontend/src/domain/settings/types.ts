/** 対局の設定の型 */
import type { TimeControl } from '../clock/types'
import type { CpuLevel } from '../cpu/levels'
import type { CpuCharacterId } from '../cpu/character'
import type { Handicap } from '../shogi/handicap'
import type { Player } from '../shogi/types'

/** 対局者名。空欄なら画面では「先手」「後手」と表示する */
export interface PlayerNames {
  readonly sente: string
  readonly gote: string
}

/** 人の手番の決め方。random は振り駒 */
export type SideChoice = Player | 'random'

/** CPU と対局するときの設定 */
export interface CpuSettings {
  readonly level: CpuLevel
  /** random は「おまかせ」。対局を始めるたびに決める */
  readonly character: CpuCharacterId | 'random'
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
  readonly sente: Pick<CpuSettings, 'level' | 'character'>
  readonly gote: Pick<CpuSettings, 'level' | 'character'>
  readonly speed: WatchSpeed
}

/** 対局の設定（開始のダイアログで選び、ブラウザに保存する） */
export interface GameSettings {
  /** 相手。human は 1 台を 2 人で使う。watch は CPU どうしの対局の観戦 */
  readonly opponent: 'human' | 'cpu' | 'watch'
  /** 駒落ち。平手なら null */
  readonly handicap: Handicap | null
  readonly players: PlayerNames
  readonly cpu: CpuSettings
  readonly watch: WatchSettings
  readonly timeControl: TimeControl
}

/** 対局の設定の型 */
import type { TimeControl } from '../clock/types'
import type { CpuLevel } from '../cpu/levels'
import type { CpuStyle } from '../cpu/style'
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
  readonly style: CpuStyle | 'random'
  /** 人の手番 */
  readonly side: SideChoice
  readonly humanName: string
}

/** 対局の設定（開始のダイアログで選び、ブラウザに保存する） */
export interface GameSettings {
  /** 相手。human は 1 台を 2 人で使う */
  readonly opponent: 'human' | 'cpu'
  readonly players: PlayerNames
  readonly cpu: CpuSettings
  readonly timeControl: TimeControl
}

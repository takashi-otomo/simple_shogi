/** 対局の設定の型 */
import type { TimeControl } from '../clock/types'

/** 対局者名。空欄なら画面では「先手」「後手」と表示する */
export interface PlayerNames {
  readonly sente: string
  readonly gote: string
}

/** 対局の設定（開始のダイアログで選び、ブラウザに保存する） */
export interface GameSettings {
  readonly players: PlayerNames
  readonly timeControl: TimeControl
}

/** 対局の記録と統計の型 */
import type { TimeControl } from '../clock/types'
import type { EndReason } from '../game/types'
import type { PlayerNames } from '../settings/types'
import type { Player } from '../shogi/types'

/** 対局履歴の 1 件 */
export interface GameRecord {
  id: string
  /** ISO 8601 */
  startedAt: string
  /** ISO 8601 */
  endedAt: string
  /** 引き分け（endReason が repetition）のときだけ null */
  winner: Player | null
  endReason: EndReason
  totalMoves: number
  elapsedSeconds: number
  senteSeconds: number
  goteSeconds: number
  /**
   * 指し手の列（moveCode.ts の形式。例: '7776'・'8822+'・'2423='・'bishop*95'）。
   * 対局の再生と棋譜の書き出しに使う。棋譜を保存する前の記録には無い
   */
  moves?: string[]
  /** 対局者名（2026-12-19 以降の記録） */
  players?: PlayerNames
  /** 持ち時間の設定（2026-12-19 以降の記録） */
  timeControl?: TimeControl
}

export interface HistoryStats {
  total: number
  senteWins: number
  goteWins: number
  /** 0〜100 の整数（四捨五入）。対局 0 件なら 0 */
  senteWinRate: number
  goteWinRate: number
  /** 引き分け（千日手）の局数 */
  draws: number
  checkmates: number
  resigns: number
  /** 連続王手の千日手で終わった局数 */
  perpetualChecks: number
  /** 時間切れで終わった局数 */
  timeouts: number
  /** 四捨五入した整数。0 件なら 0 */
  averageMoves: number
  /** 四捨五入した整数（秒）。0 件なら 0 */
  averageSeconds: number
}

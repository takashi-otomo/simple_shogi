/** 対局の記録と統計の型 */
import type { TimeControl } from '../clock/types'
import type { GameAnalysis } from '../cpu/analysis'
import type { StoryLevel } from '../cpu/levels'
import type { CpuOpponent } from '../cpu/opponent'
import type { CpuStyle } from '../cpu/style'
import type { EndReason } from '../game/types'
import type { PlayerNames } from '../settings/types'
import type { Handicap } from '../shogi/handicap'
import type { Player } from '../shogi/types'

/** 対局履歴の 1 件 */
export interface GameRecord {
  readonly id: string
  /** ISO 8601 */
  readonly startedAt: string
  /** ISO 8601 */
  readonly endedAt: string
  /** 引き分け（endReason が repetition か moveLimit）と、運営が終わらせた対局（stopped）だけ null */
  readonly winner: Player | null
  readonly endReason: EndReason
  readonly totalMoves: number
  readonly elapsedSeconds: number
  readonly senteSeconds: number
  readonly goteSeconds: number
  /**
   * 指し手の列（moveCode.ts の形式。例: '7776'・'8822+'・'2423='・'bishop*95'）。
   * 対局の再生と棋譜の書き出しに使う。棋譜を保存する前の記録には無い
   */
  readonly moves?: readonly string[]
  /** 対局者名（2026-12-19 以降の記録） */
  readonly players?: PlayerNames
  /** 持ち時間の設定（2026-12-19 以降の記録） */
  readonly timeControl?: TimeControl
  /** 駒落ち。平手なら省く */
  readonly handicap?: Handicap
  /** 相手の CPU（2026-12-26 以降の、CPU との対局の記録だけ） */
  readonly cpu?: CpuOpponent
  /** 対局中に待ったを使った。使っていなければ省く（2026-12-26 以降の記録） */
  readonly usedUndo?: boolean
  /** 形勢を調べた結果。調べていなければ無い */
  readonly analysis?: GameAnalysis
}

export interface HistoryStats {
  readonly total: number
  readonly senteWins: number
  readonly goteWins: number
  /** 平手の対局だけで数えた勝率。0〜100 の整数（四捨五入）。対局 0 件なら 0 */
  readonly senteWinRate: number
  readonly goteWinRate: number
  /** 引き分けの局数 */
  readonly draws: number
  readonly checkmates: number
  readonly resigns: number
  /** 連続王手の千日手で終わった局数 */
  readonly perpetualChecks: number
  /** 時間切れで終わった局数 */
  readonly timeouts: number
  /** 四捨五入した整数。0 件なら 0 */
  readonly averageMoves: number
  /** 四捨五入した整数（秒）。0 件なら 0 */
  readonly averageSeconds: number
}

/** 達成の id。保存に残るので、後から変えない */
export type AchievementId =
  | `win-level-${StoryLevel}`
  | 'win-handicap-giver'
  | 'win-handicap-receiver'
  | 'win-all-styles'
  | `tsume-${10 | 30 | 100}`

export interface Achievement {
  /** 最初に達成した時刻（ISO 8601） */
  readonly achievedAt: string
  /** 待ったを使った勝ちだけで達成している */
  readonly usedUndo: boolean
}

/** 達成と、そこまでの途中経過。対局履歴とは別に保存し、履歴を消しても残す */
export interface AchievementProgress {
  readonly achieved: Readonly<Partial<Record<AchievementId, Achievement>>>
  /** 勝ったことのある CPU の戦法。usedUndo は、待ったを使った勝ちしかないか */
  readonly styleWins: Readonly<Partial<Record<CpuStyle, { readonly usedUndo: boolean }>>>
}

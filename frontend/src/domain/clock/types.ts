/** 時計と持ち時間の型 */
import type { Player } from '../shogi/types'

/**
 * 持ち時間。秒で持つ。mainSeconds と byoyomiSeconds が両方 0 なら時間制限なし（使った時間を記録するだけ）。
 * - mainSeconds > 0, byoyomiSeconds = 0: 切れ負け（持ち時間を使い切ったら負け）
 * - byoyomiSeconds > 0: 持ち時間を使い切ったあとは、1 手ごとに byoyomiSeconds 以内に指す（超えたら負け）
 */
export interface TimeControl {
  readonly mainSeconds: number
  readonly byoyomiSeconds: number
  /** 考慮時間（1 回 1 分）の回数。秒読みを過ぎると自動で使う。省略すると無し。秒読みが無ければ使えない */
  readonly considerationCount?: number
  /**
   * 持ち時間の引き方。省略するとチェスクロック方式（使った時間をすべて引く）。
   * stopwatch はストップウォッチ方式（1 手ごとに 1 分未満を切り捨てて引く）
   */
  readonly counting?: 'stopwatch'
}

/** 持ち時間があるときの、1 人分の残り時間の表示（秒、切り上げ） */
export interface PlayerClockLimit {
  /** 持ち時間の残り。使い切ったら 0 */
  readonly mainLeft: number
  /** 秒読みの残り。考慮時間を使っている間は、その 1 分の残り。秒読みが無い設定なら null。持ち時間が残っている間は byoyomiSeconds（満タン） */
  readonly byoyomiLeft: number | null
  /** 持ち時間を使い切って秒読みに入っているか */
  readonly inByoyomi: boolean
  /** 考慮時間。無い設定なら省く */
  readonly consideration?: {
    /** まだ使い始めていない回数 */
    readonly left: number
    /** いま使っているか */
    readonly active: boolean
  }
}

export interface ClockState {
  /** 対局開始からの経過秒 */
  readonly elapsed: number
  /** 完了した手番の消費秒の合計（現在の手番の考慮時間は含まない。終局時に加算される） */
  readonly sente: number
  readonly gote: number
  /** 現在の手番の考慮秒（対局中のみ。終局後と対局前は 0） */
  readonly currentThink: number
  /** 持ち時間があるときの残り。時間制限なしなら null */
  readonly limits: Readonly<Record<Player, PlayerClockLimit>> | null
  /** 持ち時間（と秒読み）を使い切った側。対局中に一度だけ立つ。なければ null */
  readonly timedOut: Player | null
}

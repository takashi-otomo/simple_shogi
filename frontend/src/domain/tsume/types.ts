/** 詰将棋の型。攻方は先手、玉方は後手 */

import type { HandPieceType } from '../shogi/types'

export interface TsumeProblem {
  readonly id: string
  /** 攻方の盤の駒。'駒の種類 筋段'（例: 'pawn 53'）。成り駒は種類の後ろに '+'（例: 'rook+ 28'） */
  readonly attackers: readonly string[]
  /** 玉方の盤の駒。書き方は attackers と同じ。残りの駒はすべて玉方の持ち駒になる */
  readonly defenders: readonly string[]
  /** 攻方の持ち駒 */
  readonly hand: readonly HandPieceType[]
  /** 正解の手順（moveCode の形式）。攻方・玉方の順で、1 手詰なら 1 手だけ */
  readonly solution: readonly string[]
  /** 難易度。docs/tsume-difficulty.md のルールで決め、テストで確かめる */
  readonly level: TsumeLevel
}

/** 難易度の段階。1 がいちばん易しい */
export type TsumeLevel = 1 | 2 | 3 | 4 | 5

/** 解いている途中・正解・不正解 */
export type TsumeStatus = 'solving' | 'correct' | 'incorrect'

/** 詰将棋の型。攻方は先手、玉方は後手 */

import type { HandPieceType, KifuEntry, Position } from '../shogi/types'

export interface TsumeProblem {
  readonly id: string
  /** 攻方の盤の駒。'駒の種類 筋段'（例: 'pawn 53'）。成り駒は種類の後ろに '+'（例: 'rook+ 28'） */
  readonly attackers: readonly string[]
  /** 玉方の盤の駒。書き方は attackers と同じ。残りの駒はすべて玉方の持ち駒になる */
  readonly defenders: readonly string[]
  /** 攻方の持ち駒 */
  readonly hand: readonly HandPieceType[]
  /** 正解の手（moveCode の形式） */
  readonly answer: string
}

export type TsumeJudgement =
  | {
      readonly kind: 'correct' | 'incorrect'
      /** 答えの手を指した後の局面と、その手 */
      readonly position: Position
      readonly entry: KifuEntry
    }
  /** 答えとして数えない手 */
  | { readonly kind: 'rejected'; readonly reason: 'illegal' | 'promotionChoiceRequired' }

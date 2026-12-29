import type { Thinking } from '../../domain/cpu/chooseMove'
import type { MateLimits } from '../../domain/cpu/mate'
import type { Past } from '../../domain/cpu/search'
import type { MoveCommand } from '../../domain/shogi/moveCommand'
import type { Position } from '../../domain/shogi/types'

export interface CpuRequest {
  readonly position: Position
  /** これまでの対局。千日手になる手を見分けるために使う */
  readonly past: Past
  readonly thinking: Thinking
  /** 投了を決めるときに読む手数と量 */
  readonly resign: MateLimits
  /** 考え始めてからこれだけたったら、読むのをやめて指す（ミリ秒）。省略すると、最後まで読む */
  readonly stopAfterMs?: number
  /** 手を後から確かめられるようにする SEED。省略すると、毎回違う乱数で選ぶ */
  readonly seed?: string
}

/** 手を選んだときの様子 */
export interface CpuThought {
  /** CPU の側から見た読みの点。分からなければ null */
  readonly score: number | null
  /** 時間を確かめた何回目で、読むのをやめたか。最後まで読んだら null。同じ手を計算し直すために使う */
  readonly stoppedAt: number | null
}

/** CPU の答え。受けがなければ、指さずに投了する */
export type CpuChoice = MoveCommand | 'resign'

/** CPU の思考。画面を固まらせずに考える */
export interface CpuPlayer {
  /**
   * 指し手か投了を返す。考えられなければ、失敗した Promise を返す。
   * signal で中止したら考えるのを止める。そのときの Promise は、終わらなくても失敗してもよい。
   * onThought には、答えを返す前に、読んだ様子を知らせる
   */
  choose(
    request: CpuRequest,
    signal: AbortSignal,
    onThought?: (thought: CpuThought) => void
  ): Promise<CpuChoice>
}

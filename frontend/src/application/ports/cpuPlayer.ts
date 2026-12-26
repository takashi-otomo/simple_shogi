import type { Thinking } from '../../domain/cpu/chooseMove'
import type { Past } from '../../domain/cpu/search'
import type { MoveCommand } from '../../domain/shogi/moveCommand'
import type { Position } from '../../domain/shogi/types'

export interface CpuRequest {
  readonly position: Position
  /** これまでの対局。千日手になる手を見分けるために使う */
  readonly past: Past
  readonly thinking: Thinking
  /** 考え始めてからこれだけたったら、読むのをやめて指す（ミリ秒）。省略すると、最後まで読む */
  readonly stopAfterMs?: number
}

/** CPU の思考。画面を固まらせずに考える */
export interface CpuPlayer {
  /**
   * 指し手を返す。考えられなければ、失敗した Promise を返す。
   * signal で中止したら考えるのを止める。そのときの Promise は、終わらなくても失敗してもよい
   */
  choose(request: CpuRequest, signal: AbortSignal): Promise<MoveCommand>
}

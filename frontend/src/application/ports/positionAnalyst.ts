import type { Evaluation } from '../../domain/cpu/analysis'
import type { Position } from '../../domain/shogi/types'

/** 局面の形勢を調べる。画面を固まらせずに計算する */
export interface PositionAnalyst {
  /** 調べられないとき・signal で中止したときは、失敗した Promise を返す */
  analyze(position: Position, signal: AbortSignal): Promise<Evaluation>
}

/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { search, type Past, type SearchLimits } from './search'

/**
 * 先を読んで、いちばん点の高い手を返す。指せる手がなければ null。
 * @param random 0 以上 1 未満の乱数。候補の手から 1 つを選ぶのに使う
 */
export function chooseMove(
  position: Position,
  random: () => number,
  limits: SearchLimits,
  past?: Past
): MoveCommand | null {
  const { candidates } = search(position, limits, past)
  if (candidates.length === 0) return null
  return candidates[Math.floor(random() * candidates.length)].command
}

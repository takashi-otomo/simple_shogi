/** CPU の指し手を選ぶ。いまは 1 手だけ読む */
import type { MoveCommand } from '../shogi/moveCommand'
import { isCheckmate } from '../shogi/rules'
import type { Position } from '../shogi/types'
import { evaluate } from './evaluate'
import { applyCommand, listLegalMoves } from './legalMoves'

/** 詰ませる手の点。駒の点をすべて足しても届かない大きさ */
const MATE_SCORE = 1_000_000

/**
 * すべての合法手を 1 手ずつ試し、いちばん点の高い手を返す。指せる手がなければ null。
 * @param random 0 以上 1 未満の乱数。同じ点の手から 1 つを選ぶのに使う
 */
export function chooseMove(position: Position, random: () => number): MoveCommand | null {
  let bestScore = -Infinity
  let best: MoveCommand[] = []
  for (const command of listLegalMoves(position)) {
    const next = applyCommand(position, command)
    const score = isCheckmate(next) ? MATE_SCORE : evaluate(next, position.turn)
    if (score > bestScore) {
      bestScore = score
      best = []
    }
    if (score === bestScore) best.push(command)
  }
  return best.length === 0 ? null : best[Math.floor(random() * best.length)]
}

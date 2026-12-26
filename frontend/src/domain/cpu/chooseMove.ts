/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand } from './legalMoves'
import { findMate, type MateLimits } from './mate'
import { search, type Past, type ScoredMove, type SearchLimits } from './search'

/** 考え方の設定 */
export interface Thinking extends Omit<SearchLimits, 'margin' | 'exclude'> {
  /**
   * わざと最善でない手も選ぶ幅。候補の手の点に、0 からこの値までの乱数を足して選ぶ。
   * 最善との差が大きい手ほど選ばれにくく、差がこの値を超える手は選ばない
   */
  readonly noise?: number
  /** 指定すると、自分の短い詰みを探し、相手の短い詰みを避ける */
  readonly mate?: MateLimits
}

/** 選んだ手の後に、相手の詰みがないかを調べる回数の上限。1 手にかかる時間を抑えるため */
const MAX_SAFETY_CHECKS = 20
/** 候補がすべて詰まされる手だったときに、残りの手を読み直す回数の上限 */
const MAX_RETRIES = 6

/**
 * 先を読んで、いちばん点の高い手を返す。指せる手がなければ null。
 * @param random 0 以上 1 未満の乱数。候補の手から 1 つを選ぶのに使う
 */
export function chooseMove(
  position: Position,
  random: () => number,
  thinking: Thinking,
  past?: Past
): MoveCommand | null {
  const { mate, noise = 0 } = thinking
  if (mate) {
    const own = findMate(position, mate)
    if (own.kind === 'mate') return own.line[0]
  }

  /** 点に乱数を足して、いちばん高い手を選ぶ。noise が 0 なら、同じ点の手から等しい割合で選ぶ */
  const pick = (moves: readonly ScoredMove[]): MoveCommand => {
    if (noise === 0) return moves[Math.floor(random() * moves.length)].command
    const shaken = moves.map(({ command, score }) => ({ command, score: score + random() * noise }))
    return shaken.reduce((best, move) => (move.score > best.score ? move : best)).command
  }

  const dangerous: MoveCommand[] = []
  for (let i = 0; i <= MAX_RETRIES; i += 1) {
    let { candidates } = search(position, { ...thinking, margin: noise, exclude: dangerous }, past)
    while (candidates.length > 0) {
      const command = pick(candidates)
      if (!mate || dangerous.length >= MAX_SAFETY_CHECKS) return command
      if (findMate(applyCommand(position, command), mate).kind !== 'mate') return command
      dangerous.push(command)
      candidates = candidates.filter((candidate) => candidate.command !== command)
    }
  }
  // どの手でも詰まされるなら、読みの点がいちばん高かった手を指す。指せる手がなければ null
  return dangerous[0] ?? null
}

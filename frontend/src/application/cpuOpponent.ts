/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { Thinking } from '../domain/cpu/chooseMove'
import type { Game } from '../domain/game/game'
import type { Player } from '../domain/shogi/types'

/** 対局の相手の CPU */
export interface CpuOpponent {
  /** CPU が指す側 */
  readonly side: Player
  readonly thinking: Thinking
}

/** 人の手番の決め方。random は振り駒 */
export type SideChoice = Player | 'random'

/** @param random 0 以上 1 未満の乱数。振り駒のときだけ使う */
export function decideHumanSide(choice: SideChoice, random: () => number): Player {
  if (choice !== 'random') return choice
  return random() < 0.5 ? 'sente' : 'gote'
}

export function isCpuTurn({ game, cpu }: { game: Game; cpu: CpuOpponent | null }): boolean {
  return game.status === 'playing' && cpu?.side === game.position.turn
}

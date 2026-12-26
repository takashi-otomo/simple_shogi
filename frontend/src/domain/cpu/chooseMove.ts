/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand } from './legalMoves'
import { findMate, type MateLimits } from './mate'
import { search, type Past, type SearchLimits } from './search'

/** 考え方の設定 */
export interface Thinking extends SearchLimits {
  /** 指定すると、自分の短い詰みを探し、相手の短い詰みを避ける */
  readonly mate?: MateLimits
}

/** 相手に詰みのある手を外して、読み直す回数の上限 */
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
  const { mate } = thinking
  if (mate) {
    const own = findMate(position, mate)
    if (own.kind === 'mate') return own.line[0]
  }

  const pick = (commands: readonly MoveCommand[]) =>
    commands[Math.floor(random() * commands.length)]
  const isSafe = (command: MoveCommand) =>
    !mate || findMate(applyCommand(position, command), mate).kind !== 'mate'

  const dangerous: MoveCommand[] = []
  let firstChoice: MoveCommand | null = null
  for (let i = 0; i <= MAX_RETRIES; i += 1) {
    const { candidates } = search(position, { ...thinking, exclude: dangerous }, past)
    if (candidates.length === 0) break
    const commands = candidates.map(({ command }) => command)
    const safe = commands.filter(isSafe)
    if (safe.length > 0) return pick(safe)
    firstChoice ??= pick(commands)
    dangerous.push(...commands)
  }
  // どの手でも詰まされるなら、読みの点がいちばん高い手を指す
  return firstChoice
}

/** CPU の投了。どの手を指しても詰まされるかを確かめる */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand, listLegalMoves, sameCommand } from './legalMoves'
import type { CpuLevel } from './levels'
import { findMate, type MateLimits } from './mate'

/** 1 回の判定で調べる局面の数の上限を、詰み探し 1 回の上限の何倍までにするか */
const TOTAL_BUDGET = 5

/** 投了を決めるときに読む手数。弱い段階は、勝った理由が見て分かるように、詰む直前まで指す */
export function resignLimitsOf(level: CpuLevel): MateLimits {
  if (level <= 6) return { plies: 1, maxNodes: 1_000 }
  return level <= 8 ? { plies: 3, maxNodes: 1_000 } : { plies: 5, maxNodes: 4_000 }
}

/**
 * 手番側がどの手を指しても、相手の王手の連続で詰まされるか。読み切れなければ false
 * @param chosen 指すつもりの手。先に確かめ、これで詰まされなければすぐに終わる
 */
export function isHopeless(position: Position, chosen: MoveCommand, limits: MateLimits): boolean {
  let nodes = limits.maxNodes * TOTAL_BUDGET
  /** 相手の詰まし方の初手。どの手にも同じ手で詰まされることが多い */
  let threat: MoveCommand | undefined
  const losesAfter = (command: MoveCommand): boolean => {
    const maxNodes = Math.min(limits.maxNodes, nodes)
    if (maxNodes <= 0) return false
    const reply = findMate(applyCommand(position, command), { ...limits, maxNodes }, threat)
    nodes -= reply.nodes
    if (reply.kind !== 'mate') return false
    threat = reply.line[0]
    return true
  }
  return (
    losesAfter(chosen) &&
    listLegalMoves(position).every((command) => sameCommand(command, chosen) || losesAfter(command))
  )
}

/** 王手の連続で詰ませられるかを調べる。読み方の説明は docs/cpu-player.md */
import type { MoveCommand } from '../shogi/moveCommand'
import { isInCheck } from '../shogi/rules'
import type { Position } from '../shogi/types'
import { applyCommand, listLegalMoves, sameCommand } from './legalMoves'
import { sortByGain } from './evaluate'
import { TIME_CHECK_INTERVAL } from './search'

export interface MateLimits {
  /** 詰みまでの手数の上限（奇数） */
  readonly plies: number
  /** 調べる局面の数の上限 */
  readonly maxNodes: number
  /** 時間切れか。時間切れなら「分からない」で終わる */
  readonly isTimeUp?: () => boolean
}

export type MateResult = {
  /** 調べた局面の数 */
  readonly nodes: number
} &
  /** 詰む。line は詰みまでの手順で、受ける側は長く逃げる手を選ぶ */
  (
    | { readonly kind: 'mate'; readonly line: readonly MoveCommand[] }
    /** plies 手以内には詰まない */
    | { readonly kind: 'none' }
    /** 上限に達したので分からない。「詰まない」と扱ってはいけない */
    | { readonly kind: 'unknown' }
  )

/**
 * 手番側が、王手の連続で plies 手以内に詰ませられるかを調べる
 * @param hint 詰みになりそうな初手。先に試し、詰めば手順の短さを比べずに返す
 */
export function findMate(
  position: Position,
  { plies, maxNodes, isTimeUp }: MateLimits,
  hint?: MoveCommand
): MateResult {
  let nodes = 0
  let exceeded = false

  /** 攻める側の番で、rest 手以内に詰む手順。なければ null */
  function attack(p: Position, rest: number): readonly MoveCommand[] | null {
    for (const command of sortByGain(p, listLegalMoves(p))) {
      const next = applyCommand(p, command)
      if (!isInCheck(next.board, next.turn)) continue
      const line = defend(next, rest - 1)
      if (exceeded) return null
      if (line) return [command, ...line]
    }
    return null
  }

  /** 王手された側の番で、どう受けても rest 手以内に詰むなら、いちばん長い手順。逃れられれば null */
  function defend(p: Position, rest: number): readonly MoveCommand[] | null {
    nodes += 1
    if (nodes > maxNodes || (nodes % TIME_CHECK_INTERVAL === 1 && isTimeUp?.())) {
      exceeded = true
      return null
    }
    const evasions = listLegalMoves(p)
    if (evasions.length === 0) return []
    if (rest === 0) return null
    let longest: readonly MoveCommand[] = []
    for (const command of sortByGain(p, evasions)) {
      const line = attack(applyCommand(p, command), rest - 1)
      if (!line) return null
      if (line.length + 1 > longest.length) longest = [command, ...line]
    }
    return longest
  }

  if (hint && listLegalMoves(position).some((command) => sameCommand(command, hint))) {
    const next = applyCommand(position, hint)
    const line = isInCheck(next.board, next.turn) ? defend(next, plies - 1) : null
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return { kind: 'mate', line: [hint, ...line], nodes }
  }

  // 1 手、3 手…と延ばすので、最初に見つかる詰みがいちばん短い
  for (let rest = 1; rest <= plies; rest += 2) {
    const line = attack(position, rest)
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return { kind: 'mate', line, nodes }
  }
  return { kind: 'none', nodes }
}

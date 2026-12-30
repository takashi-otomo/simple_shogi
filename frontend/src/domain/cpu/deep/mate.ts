/** 速い盤で、王手の連続で詰ませられるかを調べる。返す形と意味は ../mate.ts の findMate と同じ */
import type { MoveCommand } from '../../shogi/moveCommand'
import type { Position } from '../../shogi/types'
import type { MateLimits, MateResult } from '../mate'
import { TIME_CHECK_INTERVAL } from '../search'
import { DeepBoard, decodeMove, encodeCommand } from './board'
import { currentKernel } from './kernel'
import { MAX_SAFE_POSITIONS } from './memory'

const MAX_PLY = 32
const MOVES_PER_PLY = 600
const buffer = new Int32Array((MAX_PLY + 2) * MOVES_PER_PLY)

export function findMateDeep(
  position: Position,
  { plies, maxNodes, isTimeUp }: MateLimits,
  hint?: MoveCommand
): MateResult {
  const board = new DeepBoard(position)
  const kernel = currentKernel()
  if (kernel) {
    const answer = kernel.findMate(
      board,
      { plies, maxNodes, isTimeUp },
      hint ? encodeCommand(hint) : 0
    )
    if (answer.kind !== 'mate') return answer
    return { kind: 'mate', line: answer.moves.map(decodeMove), nodes: answer.nodes }
  }
  let nodes = 0
  let exceeded = false
  /** rest 手以内には詰まないと分かった、受ける側の局面 */
  const safe = new Map<string, number>()

  /** 攻める側の番で、rest 手以内に詰む手順。なければ null */
  function attack(rest: number, ply: number): number[] | null {
    const start = ply * MOVES_PER_PLY
    const end = board.generate(buffer, start, 'all')
    for (let i = start; i < end; i += 1) {
      const move = buffer[i]
      if (!board.givesCheck(move)) continue
      board.make(move)
      const line = board.wasIllegal(move, buffer, (ply + 1) * MOVES_PER_PLY)
        ? null
        : defend(rest - 1, ply + 1)
      board.unmake(move)
      if (exceeded) return null
      if (line) return [move, ...line]
    }
    return null
  }

  /** 王手された側の番で、どう受けても rest 手以内に詰むなら、いちばん長い手順。逃れられれば null */
  function defend(rest: number, ply: number): number[] | null {
    nodes += 1
    if (nodes > maxNodes || (nodes % TIME_CHECK_INTERVAL === 1 && isTimeUp?.())) {
      exceeded = true
      return null
    }
    const key = `${board.low},${board.high}`
    if ((safe.get(key) ?? -1) >= rest) return null
    const start = ply * MOVES_PER_PLY
    const end = board.generate(buffer, start, 'all')
    let longest: number[] = []
    for (let i = start; i < end; i += 1) {
      const move = buffer[i]
      board.make(move)
      if (board.wasIllegal(move, buffer, (ply + 1) * MOVES_PER_PLY)) {
        board.unmake(move)
        continue
      }
      const line = rest === 0 ? null : attack(rest - 1, ply + 1)
      board.unmake(move)
      if (exceeded) return null
      if (!line) {
        if (safe.size < MAX_SAFE_POSITIONS || safe.has(key)) safe.set(key, rest)
        return null
      }
      if (line.length + 1 > longest.length) longest = [move, ...line]
    }
    return longest
  }

  const found = (moves: readonly number[]): MateResult => ({
    kind: 'mate',
    line: moves.map(decodeMove),
    nodes
  })

  if (hint) {
    const move = encodeCommand(hint)
    const end = board.generate(buffer, 0, 'all')
    if (buffer.subarray(0, end).includes(move) && board.givesCheck(move)) {
      board.make(move)
      const line = board.wasIllegal(move, buffer, MOVES_PER_PLY) ? null : defend(plies - 1, 1)
      board.unmake(move)
      if (exceeded) return { kind: 'unknown', nodes }
      if (line) return found([move, ...line])
    }
  }
  // 1 手、3 手…と延ばすので、最初に見つかる詰みがいちばん短い
  for (let rest = 1; rest <= Math.min(plies, MAX_PLY - 1); rest += 2) {
    const line = attack(rest, 0)
    if (exceeded) return { kind: 'unknown', nodes }
    if (line) return found(line)
  }
  return { kind: 'none', nodes }
}

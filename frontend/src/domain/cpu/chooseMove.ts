/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand, sameCommand } from './legalMoves'
import { findMate, type MateLimits } from './mate'
import { search, type Past, type ScoredMove, type SearchLimits } from './search'
import { plannedMove, type CpuStyle } from './style'

/** 考え方の設定 */
export interface Thinking extends Omit<SearchLimits, 'margin' | 'exclude'> {
  /**
   * わざと最善でない手も選ぶ幅。候補の手の点に、0 からこの値までの乱数を足して選ぶ。
   * 最善との差が大きい手ほど選ばれにくく、差がこの値を超える手は選ばない
   */
  readonly noise?: number
  /** 指定すると、自分の短い詰みを探し、相手の短い詰みを避ける */
  readonly mate?: MateLimits
  /** 戦法のクセ。省略すると、クセなしで指す */
  readonly style?: CpuStyle
}

/** 戦法の手を指すために、最善の手より損をしてもよい点。歩 1 枚（100 点）より小さくする */
const STYLE_TOLERANCE = 60

/**
 * 選んだ手の後に相手の詰みがないかを調べる量の合計を、詰み探し 1 回の上限の何倍までにするか。
 * 詰まされそうな局面では何手も調べるので、1 手にかかる時間を抑えるため
 */
const SAFETY_BUDGET = 3
/** 候補がすべて詰まされる手だったときに、残りの手を読み直す回数の上限 */
const MAX_RETRIES = 6
/** 読み直すときに調べる局面の数は、最初のこの分の 1 にする */
const RETRY_SHARE = 6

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
  const { mate, noise = 0, style } = thinking
  if (mate) {
    const own = findMate(position, mate)
    if (own.kind === 'mate') return own.line[0]
  }

  /** 点に乱数を足して、いちばん高い手を選ぶ。noise が 0 なら、同じ点の手から等しい割合で選ぶ */
  const pickByScore = (moves: readonly ScoredMove[]): MoveCommand => {
    if (noise === 0) return moves[Math.floor(random() * moves.length)].command
    const shaken = moves.map(({ command, score }) => ({ command, score: score + random() * noise }))
    return shaken.reduce((best, move) => (move.score > best.score ? move : best)).command
  }

  const planned = style ? plannedMove(position, past?.kifu ?? [], style) : null
  const margin = planned ? Math.max(noise, STYLE_TOLERANCE) : noise

  /** 大きな損にならなければ戦法の手、そうでなければ点で選ぶ。moves は点の高い順 */
  const pick = (moves: readonly ScoredMove[]): MoveCommand => {
    const best = moves[0].score
    const inStyle = moves.find(
      ({ command, score }) =>
        planned && sameCommand(command, planned) && score >= best - STYLE_TOLERANCE
    )
    return inStyle?.command ?? pickByScore(moves.filter(({ score }) => score >= best - noise))
  }

  const dangerous: MoveCommand[] = []
  /** 相手の詰まし方の初手。危ない手は、同じ手で詰まされることが多い */
  let threat: MoveCommand | undefined
  let safetyNodes = (mate?.maxNodes ?? 0) * SAFETY_BUDGET
  for (let i = 0; i <= MAX_RETRIES; i += 1) {
    const maxNodes = thinking.maxNodes && Math.ceil(thinking.maxNodes / (i === 0 ? 1 : RETRY_SHARE))
    const limits = { ...thinking, maxNodes, margin, exclude: dangerous }
    let { candidates } = search(position, limits, past)
    while (candidates.length > 0) {
      const command = pick(candidates)
      if (!mate || safetyNodes <= 0) return command
      const maxNodes = Math.min(mate.maxNodes, safetyNodes)
      const reply = findMate(applyCommand(position, command), { ...mate, maxNodes }, threat)
      if (reply.kind !== 'mate') return command
      safetyNodes -= reply.nodes
      threat = reply.line[0]
      dangerous.push(command)
      candidates = candidates.filter((candidate) => candidate.command !== command)
    }
  }
  // どの手でも詰まされるなら、読みの点がいちばん高かった手を指す。指せる手がなければ null
  return dangerous[0] ?? null
}

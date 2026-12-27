/** CPU の指し手を選ぶ */
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { applyCommand, sameCommand } from './legalMoves'
import { findMate, type MateLimits } from './mate'
import { findMateDeep } from './deep/mate'
import { searchDeep } from './deep/search'
import { MATE_SCORE, search, type Past, type ScoredMove, type SearchLimits } from './search'
import { plannedMoves, type CpuStyle } from './style'
import { TASTE_NOISE, tasteOf, type CpuTaste } from './taste'

/** 選んだ手について、読んだ内容 */
export interface Reading {
  /** 読み終えた手数 */
  readonly depth: number
  /** 調べた局面の数 */
  readonly nodes: number
  /** 手番側から見た点。詰みは MATE_SCORE から手数を引いた値 */
  readonly score: number
  /** 選んだ手と、分かっていればその後の手順 */
  readonly line: readonly MoveCommand[]
}

/** 考え方の設定 */
export interface Thinking extends Omit<SearchLimits, 'margin' | 'exclude' | 'continues'> {
  /**
   * わざと最善でない手も選ぶ幅。候補の手の点に、0 からこの値までの乱数を足して選ぶ。
   * 最善との差が大きい手ほど選ばれにくく、差がこの値を超える手は選ばない
   */
  readonly noise?: number
  /** 指定すると、候補の手が競っている難しい局面で、この深さと量まで読み直す */
  readonly longer?: Pick<SearchLimits, 'depth' | 'maxNodes'>
  /** 遠くまで読む探索（deep/）を使うか。省略すると、段階 1〜10 の探索を使う */
  readonly deep?: boolean
  /** 指定すると、自分の短い詰みを探し、相手の短い詰みを避ける */
  readonly mate?: MateLimits
  /** 戦法のクセ。省略すると、クセなしで指す */
  readonly style?: CpuStyle
  /** 好きな手のクセ。省略すると、好みなしで指す */
  readonly taste?: CpuTaste
  /** 手を選んだときに、読んだ内容を知らせる */
  readonly onRead?: (reading: Reading) => void
}

/** 戦法の手を指すために、最善の手より損をしてもよい点。歩 1 枚（100 点）より小さくする */
const STYLE_TOLERANCE = 60

/** 好きな手の点に足す量。noise にかける割合と、noise の小さい段階での下限（歩の 4 割） */
const TASTE_SHARE = 0.35
const TASTE_MIN = 40

/** 最善の手との差がこの点に入る手がほかにあれば、難しい局面とする（歩の半分） */
const CLOSE_SCORE = 50

/**
 * 選んだ手の後に相手の詰みがないかを調べる量の合計を、詰み探し 1 回の上限の何倍までにするか。
 * 詰まされそうな局面では何手も調べるので、1 手にかかる時間を抑えるため
 */
const SAFETY_BUDGET = 3
/** 候補がすべて詰まされる手だったときに、残りの手を読み直す回数の上限 */
const MAX_RETRIES = 6
/** 読み直すときに調べる局面の数は、最初のこの分の 1 にする */
const RETRY_SHARE = 6

/** 最善の手と、ほとんど差のない手がほかにあるか。moves は点の高い順 */
const isClose = (moves: readonly ScoredMove[]): boolean =>
  moves.length > 1 && moves[1].score >= moves[0].score - CLOSE_SCORE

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
  const { style, taste, isTimeUp, longer, onRead } = thinking
  const noise = (thinking.noise ?? 0) * ((taste && TASTE_NOISE[taste]) ?? 1)
  const mate = thinking.mate && { ...thinking.mate, isTimeUp }
  const read = thinking.deep ? searchDeep : search
  const solve = thinking.deep ? findMateDeep : findMate
  if (mate) {
    const own = solve(position, mate)
    if (own.kind === 'mate') {
      const { line, nodes } = own
      onRead?.({ depth: line.length, nodes, score: MATE_SCORE - line.length, line })
      return line[0]
    }
  }

  const tasteBonus = taste ? Math.max(noise * TASTE_SHARE, TASTE_MIN) : 0
  const bonusOf = (command: MoveCommand): number =>
    taste ? tasteOf(position, command, taste) * tasteBonus : 0

  /** 点に乱数を足して、いちばん高い手を選ぶ。noise が 0 なら、同じ点の手から等しい割合で選ぶ */
  const pickByScore = (moves: readonly ScoredMove[]): MoveCommand => {
    if (noise === 0 && !taste) return moves[Math.floor(random() * moves.length)].command
    const shaken = moves.map(({ command, score }) => ({
      command,
      score: score + random() * noise + bonusOf(command)
    }))
    return shaken.reduce((best, move) => (move.score > best.score ? move : best)).command
  }

  const planned = style ? plannedMoves(position, past?.kifu ?? [], style) : []
  /** 最善の手との差がこれを超える手は、乱数と好みを足しても選ばない */
  const range = Math.max(noise, tasteBonus)
  const margin = Math.max(range, planned.length > 0 ? STYLE_TOLERANCE : 0, longer ? CLOSE_SCORE : 0)

  /** 戦法の手順のうち、大きな損にならない最初の手。なければ、そうでなければ点で選ぶ。moves は点の高い順 */
  const pick = (moves: readonly ScoredMove[]): ScoredMove => {
    const best = moves[0].score
    const small = moves.filter(({ score }) => score >= best - STYLE_TOLERANCE)
    const inStyle = planned.find((move) => small.some(({ command }) => sameCommand(command, move)))
    const command = inStyle ?? pickByScore(moves.filter(({ score }) => score >= best - range))
    return moves.find((move) => sameCommand(move.command, command))!
  }

  const dangerous: MoveCommand[] = []
  /** 最初に選んだ、詰まされる手の読み */
  let losing: Reading | undefined
  let nodes = 0
  /** 相手の詰まし方の初手。危ない手は、同じ手で詰まされることが多い */
  let threat: MoveCommand | undefined
  let safetyNodes = (mate?.maxNodes ?? 0) * SAFETY_BUDGET
  for (let i = 0; i <= MAX_RETRIES; i += 1) {
    const maxNodes = thinking.maxNodes && Math.ceil(thinking.maxNodes / (i === 0 ? 1 : RETRY_SHARE))
    const limits = { ...thinking, maxNodes, margin, exclude: dangerous, continues: i > 0 }
    let result = read(position, limits, past)
    nodes += result.nodes
    if (i === 0 && longer && isClose(result.candidates) && !isTimeUp?.()) {
      result = read(position, { ...limits, ...longer }, past)
      nodes += result.nodes
    }
    const { depth } = result
    let { candidates } = result
    while (candidates.length > 0) {
      const { command, score } = pick(candidates)
      const decide = () => {
        onRead?.({ depth, nodes, score, line: [command] })
        return command
      }
      if (!mate || safetyNodes <= 0 || isTimeUp?.()) return decide()
      const maxNodes = Math.min(mate.maxNodes, safetyNodes)
      const reply = solve(applyCommand(position, command), { ...mate, maxNodes }, threat)
      if (reply.kind !== 'mate') return decide()
      const line = [command, ...reply.line]
      losing ??= { depth, nodes, score: line.length - MATE_SCORE, line }
      safetyNodes -= reply.nodes
      threat = reply.line[0]
      dangerous.push(command)
      candidates = candidates.filter((candidate) => candidate.command !== command)
    }
  }
  // どの手でも詰まされるなら、読みの点がいちばん高かった手を指す。指せる手がなければ null
  if (losing) onRead?.({ ...losing, nodes })
  return dangerous[0] ?? null
}

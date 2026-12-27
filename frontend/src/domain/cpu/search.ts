/** 先を読んで、手番側の手に点を付ける。読み方の説明は docs/cpu-player.md */
import type { MoveCommand } from '../shogi/moveCommand'
import { judgeRepetition, positionKey } from '../shogi/repetition'
import { isInCheck } from '../shogi/rules'
import type { KifuEntry, Position } from '../shogi/types'
import type { SearchMemory } from './deep/memory'
import type { DeepTrial } from './deep/trials'
import { evaluate, sortByGain } from './evaluate'
import { applyCommand, listCaptures, listLegalMoves, sameCommand, toMove } from './legalMoves'

/** 詰みの点。詰むまでの手数を引くので、短い詰みほど高く、長く逃げるほど負けの点が小さい */
export const MATE_SCORE = 1_000_000

/** 静止探索で読む手数の上限 */
export const QUIESCENCE_PLIES = 6

export interface SearchLimits {
  /** 読む手数。1 なら自分の手だけ */
  readonly depth: number
  /** 読み終わりの局面で、駒の取り合いが終わるまで読むか */
  readonly quiescence: boolean
  /**
   * 調べる局面の数の上限。深さ 1 だけは、上限を超えてもすべての手に点を付ける
   * （超えた後は、駒の取り合いを読まない）
   */
  readonly maxNodes?: number
  /** 最善の手との点の差がこの幅に入る手も、正しい点を付けて返す */
  readonly margin?: number
  /** 時間切れか。深さ 1 だけは、時間切れでもすべての手に点を付ける（駒の取り合いは読まない） */
  readonly isTimeUp?: () => boolean
  /** 調べない手 */
  readonly exclude?: readonly MoveCommand[]
  /** 強くなるかを試している変更。遠くまで読む探索（deep/）だけが使う */
  readonly trials?: readonly DeepTrial[]
  /** 手番をまたいで使う、読んだ局面の表。CPU ごと・対局ごとに分ける。遠くまで読む探索だけが使う */
  readonly memory?: SearchMemory
  /** 直前の探索と同じ局面の読み直しか */
  readonly continues?: boolean
}

/** これまでの対局。千日手になる手を見分けるために使う */
export interface Past {
  readonly positionHistory: readonly string[]
  readonly kifu: readonly KifuEntry[]
}

export interface ScoredMove {
  readonly command: MoveCommand
  /** 手番側から見た点 */
  readonly score: number
}

export interface SearchResult {
  /** 最善の手と、margin に入る手。点の高い順。指せる手がなければ空 */
  readonly candidates: readonly ScoredMove[]
  /** 読み終えた深さ */
  readonly depth: number
  /** 調べた局面の数 */
  readonly nodes: number
}

/** 局面の数の上限に達したか、時間切れになった */
export class LimitReached extends Error {}

/** 時間切れかを、この数の局面ごとに調べる */
export const TIME_CHECK_INTERVAL = 64

/** 指すと千日手で終局する手の点。終局しなければ null */
export function repetitionScore(
  next: Position,
  command: MoveCommand,
  before: Position,
  past: Past
): number | null {
  const positionHistory = [...past.positionHistory, positionKey(next)]
  const entry: KifuEntry = {
    move: toMove(before, command),
    notation: '',
    forcedPromotion: false,
    check: isInCheck(next.board, next.turn)
  }
  const result = judgeRepetition(positionHistory, [...past.kifu, entry])
  if (result.kind === 'none') return null
  if (result.kind === 'draw') return 0
  return result.loser === before.turn ? -(MATE_SCORE - 1) : MATE_SCORE - 1
}

export function search(position: Position, limits: SearchLimits, past?: Past): SearchResult {
  const margin = limits.margin ?? 0
  let nodes = 0
  let maxNodes = Infinity
  let isLate = false
  /** これを超えたら、取り合いを読まずに点を付ける */
  const quietAfter = limits.maxNodes ?? Infinity
  /** 深さ 1 を読み終えたか。終わるまでは、途中でやめない */
  let canStop = false

  function countNode(): void {
    nodes += 1
    if (nodes % TIME_CHECK_INTERVAL === 1 && limits.isTimeUp?.()) isLate = true
    if (nodes > maxNodes || (isLate && canStop)) throw new LimitReached()
  }

  /** 取り合いが終わるまで読む。王手されているときは、逃げる手をすべて読む */
  function quiesce(p: Position, ply: number, rest: number, alpha: number, beta: number): number {
    countNode()
    const inCheck = isInCheck(p.board, p.turn)
    const evasions = inCheck ? listLegalMoves(p) : null
    if (evasions?.length === 0) return -(MATE_SCORE - ply)
    const stand = evaluate(p, p.turn)
    if (rest === 0 || nodes > quietAfter || isLate) return stand
    // 王手されていなければ、駒を取らずに済ませることもできる
    let best = evasions ? -Infinity : stand
    if (best >= beta) return best
    for (const command of sortByGain(p, evasions ?? listCaptures(p))) {
      const next = applyCommand(p, command)
      const score = -quiesce(next, ply + 1, rest - 1, -beta, -Math.max(alpha, best))
      if (score > best) best = score
      if (best >= beta) break
    }
    return best
  }

  /** αβ 探索。点が alpha 以下か beta 以上と分かった時点で、残りの手を読まない */
  function negamax(p: Position, ply: number, depth: number, alpha: number, beta: number): number {
    if (depth === 0) {
      return quiesce(p, ply, limits.quiescence ? QUIESCENCE_PLIES : 0, alpha, beta)
    }
    countNode()
    let best = -Infinity
    for (const command of sortByGain(p, listLegalMoves(p))) {
      const next = applyCommand(p, command)
      const score = -negamax(next, ply + 1, depth - 1, -beta, -Math.max(alpha, best))
      if (score > best) best = score
      if (best >= beta) break
    }
    return best === -Infinity ? -(MATE_SCORE - ply) : best
  }

  const allowed = listLegalMoves(position).filter(
    (command) => !limits.exclude?.some((excluded) => sameCommand(excluded, command))
  )
  const roots = sortByGain(position, allowed).map((command) => {
    const next = applyCommand(position, command)
    return { command, next, fixed: past ? repetitionScore(next, command, position, past) : null }
  })

  /** depth 手まで読み、すべての手を点の高い順に並べる。margin より下の手の点は、上限の値 */
  function readRoots(order: readonly (typeof roots)[number][], depth: number) {
    let best = -Infinity
    return order
      .map((root) => {
        const alpha = best - margin - 1
        const score = root.fixed ?? -negamax(root.next, 1, depth - 1, -Infinity, -alpha)
        best = Math.max(best, score)
        return { ...root, score }
      })
      .sort((a, b) => b.score - a.score)
  }

  if (roots.length === 0) return { candidates: [], depth: 0, nodes }
  let ranked = readRoots(roots, 1)
  let depth = 1
  maxNodes = limits.maxNodes ?? Infinity
  canStop = true
  try {
    // 詰みが見つかったら、それ以上深く読んでも結果は変わらない
    while (!isLate && depth < limits.depth && Math.abs(ranked[0].score) < MATE_SCORE / 2) {
      ranked = readRoots(ranked, depth + 1)
      depth += 1
    }
  } catch (error) {
    if (!(error instanceof LimitReached)) throw error
  }
  const candidates = ranked
    .filter(({ score }) => score >= ranked[0].score - margin)
    .map(({ command, score }) => ({ command, score }))
  return { candidates, depth, nodes }
}

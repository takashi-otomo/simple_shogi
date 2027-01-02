/** 詰将棋を、どこまで解いたかの段。運営が見る人数の合計は、この名前で数える */
import { groupByMoves } from '../domain/tsume/problemFilter'
import { TSUME_PROBLEMS } from '../domain/tsume/problems'
import { TSUME_GOALS } from '../domain/record/achievements'

/** 解いた数の段。最後は全問 */
export const TSUME_COUNTS: readonly number[] = [1, ...TSUME_GOALS, TSUME_PROBLEMS.length]

const GROUPS = groupByMoves(TSUME_PROBLEMS)

export const countStep = (count: number): string => `n${count}`
export const movesStep = (moves: number, amount: 'any' | 'all'): string => `m${moves}-${amount}`

/**
 * 解いた問題から、届いた段の名前を並べる。
 * `n10` は 10 問以上、`m3-any` は 3 手詰を 1 問以上、`m3-all` は 3 手詰の全問。知らない問題は数えない
 */
export function solvedSteps(solved: Iterable<string>): readonly string[] {
  const ids = new Set(solved)
  const amounts = GROUPS.map(({ moves, problems }) => ({
    moves,
    size: problems.length,
    count: problems.filter(({ id }) => ids.has(id)).length
  }))
  const total = amounts.reduce((sum, { count }) => sum + count, 0)
  return [
    ...TSUME_COUNTS.filter((count) => total >= count).map(countStep),
    ...amounts.flatMap(({ moves, size, count }) => [
      ...(count > 0 ? [movesStep(moves, 'any')] : []),
      ...(count === size ? [movesStep(moves, 'all')] : [])
    ])
  ]
}

import type { TsumeLevel, TsumeProblem } from './types'

/** 問題の絞り込み。null は「すべて」 */
export interface TsumeProblemFilter {
  /** 詰みまでの手数 */
  readonly moves: number | null
  readonly level: TsumeLevel | null
}

/** 手数と難易度の両方に当てはまる問題を、元の順のまま返す */
export function filterProblems(
  problems: readonly TsumeProblem[],
  { moves, level }: TsumeProblemFilter
): TsumeProblem[] {
  return problems.filter(
    (problem) =>
      (moves === null || problem.solution.length === moves) &&
      (level === null || problem.level === level)
  )
}

export interface TsumeGroup {
  /** 詰みまでの手数 */
  readonly moves: number
  readonly problems: readonly TsumeProblem[]
}

/** 手数ごとに、元の順のまま分ける */
export function groupByMoves(problems: readonly TsumeProblem[]): TsumeGroup[] {
  const moves = [...new Set(problems.map(({ solution }) => solution.length))]
  return moves.map((n) => ({
    moves: n,
    problems: filterProblems(problems, { moves: n, level: null })
  }))
}

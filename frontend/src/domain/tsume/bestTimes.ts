/** 解いた 1 回の記録 */
export interface TsumeSolve {
  /** 始めてから詰むまでの時間（ミリ秒） */
  readonly ms: number
  /** そのときに使ったヒントの数 */
  readonly hints: number
}

/** 問題ごとの、最短の時間で解いたときの記録。キーは問題の id */
export type TsumeBestTimes = Readonly<Record<string, TsumeSolve>>

/** 解いた記録を加える。前より短いとき（初めて解いたときを含む）だけ替わる。ヒントの数は比べない */
export function addSolvedTime(
  best: TsumeBestTimes,
  problemId: string,
  solve: TsumeSolve
): { best: TsumeBestTimes; improved: boolean } {
  const previous = best[problemId]
  if (previous !== undefined && previous.ms <= solve.ms) return { best, improved: false }
  return { best: { ...best, [problemId]: solve }, improved: true }
}

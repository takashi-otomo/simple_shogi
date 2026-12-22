/** 問題ごとの、解くのにかかった最短の時間（ミリ秒）。キーは問題の id */
export type TsumeBestTimes = Readonly<Record<string, number>>

/** 解いた時間を加える。前の記録より短いとき（初めて解いたときを含む）だけ替わる */
export function addSolvedTime(
  best: TsumeBestTimes,
  problemId: string,
  ms: number
): { best: TsumeBestTimes; improved: boolean } {
  const previous = best[problemId]
  if (previous !== undefined && previous <= ms) return { best, improved: false }
  return { best: { ...best, [problemId]: ms }, improved: true }
}

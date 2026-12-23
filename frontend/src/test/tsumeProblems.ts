/** 問題が増えたときの一覧を確かめるための、仮の問題 */
import type { TsumeLevel, TsumeProblem } from '../domain/tsume/types'

/** 手数ごとの問題数から作る。局面はどれも同じで、難易度は番号の順に 1〜5 を繰り返す */
export function manyProblems(counts: Readonly<Record<number, number>>): TsumeProblem[] {
  return Object.entries(counts).flatMap(([moves, count]) =>
    Array.from({ length: count }, (_, i) => ({
      id: `${moves}-${i + 1}`,
      attackers: ['pawn 23'],
      defenders: ['king 21'],
      hand: ['gold' as const],
      solution: ['gold*22', ...Array<string>(Number(moves) - 1).fill('2122')],
      level: ((i % 5) + 1) as TsumeLevel
    }))
  )
}

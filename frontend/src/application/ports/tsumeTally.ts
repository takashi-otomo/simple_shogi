/** 詰将棋を解いた人数の合計を数える所。だれが解いたかは送らない */
export interface TsumeTally {
  started(problemId: string): void
  /** @param solvedIds これまでに解いた、すべての問題。数え始める前に解いた分も数えるため */
  solved(problemId: string, hints: number, solvedIds: readonly string[]): void
}

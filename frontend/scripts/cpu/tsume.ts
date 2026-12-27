/**
 * 対局と同じ探索で、アプリの詰将棋（5〜13 手詰の 150 問）がいくつ解けるかを数える。
 * 読み方を変えたとき、時間のかかる対局の前に、大きく弱くなっていないかを見る。
 * 使い方: npx tsx scripts/cpu/tsume.ts <考え方> ...（例: deep-64000 deep-64000+exchange）
 */
import { searchDeep } from '../../src/domain/cpu/deep/search'
import { MATE_SCORE } from '../../src/domain/cpu/search'
import { TSUME_PROBLEMS } from '../../src/domain/tsume/problems'
import { tsumePosition } from '../../src/domain/tsume/tsume'
import { parseThinking } from './match'

for (const text of process.argv.slice(2)) {
  const thinking = parseThinking(text)
  if (!thinking.deep) throw new Error(`deep- で始まる考え方だけを調べられる: ${text}`)
  const solved = new Map<number, number>()
  const started = performance.now()
  for (const problem of TSUME_PROBLEMS) {
    const moves = problem.solution.length
    if (moves < 5) continue
    const { candidates } = searchDeep(tsumePosition(problem), thinking)
    const isSolved = candidates.length > 0 && candidates[0].score > MATE_SCORE / 2
    solved.set(moves, (solved.get(moves) ?? 0) + (isSolved ? 1 : 0))
  }
  const total = [...solved.values()].reduce((sum, count) => sum + count, 0)
  const details = [...solved].map(([moves, count]) => `${moves}手詰 ${count}`).join('、')
  const seconds = ((performance.now() - started) / 1000).toFixed(1)
  console.log(`${text}: ${total} 問（${details}）${seconds} 秒`)
}

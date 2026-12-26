import type { Evaluation } from '../domain/cpu/analysis'
import type { Position } from '../domain/shogi/types'
import type { PositionAnalyst } from './ports/positionAnalyst'

/**
 * 対局の局面を 0 手目から順に調べる。端末に負荷をかけすぎないよう、1 局面ずつ頼む。
 * 1 局面でも調べられなければ、失敗した Promise を返す
 */
export async function analyzeGame(
  positions: readonly Position[],
  analyst: PositionAnalyst,
  signal: AbortSignal,
  onProgress: (done: number) => void
): Promise<readonly Evaluation[]> {
  const evaluations: Evaluation[] = []
  for (const position of positions) {
    evaluations.push(await analyst.analyze(position, signal))
    signal.throwIfAborted()
    onProgress(evaluations.length)
  }
  return evaluations
}

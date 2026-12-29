/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { answerCpuRequest, randomOf } from '../../application/cpuThinking'
import type { CpuChoice, CpuRequest } from '../../application/ports/cpuPlayer'

export interface CpuWorkerAnswer {
  /** 指せる手がなければ null */
  readonly choice: CpuChoice | null
  /** 選んだ手の、CPU の側から見た点 */
  readonly score: number | null
}

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  let score: number | null = null
  const choice = answerCpuRequest(data, randomOf(data), undefined, (reading) => {
    score = reading.score
  })
  self.postMessage({ choice, score } satisfies CpuWorkerAnswer)
}

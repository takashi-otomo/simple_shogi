/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { thinkOver } from '../../application/cpuThinking'
import type { CpuChoice, CpuRequest, CpuThought } from '../../application/ports/cpuPlayer'

export interface CpuWorkerAnswer extends CpuThought {
  /** 指せる手がなければ null */
  readonly choice: CpuChoice | null
}

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  self.postMessage(thinkOver(data) satisfies CpuWorkerAnswer)
}

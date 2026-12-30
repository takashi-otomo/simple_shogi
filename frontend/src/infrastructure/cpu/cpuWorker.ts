/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { thinkOver } from '../../application/cpuThinking'
import type { CpuChoice, CpuRequest, CpuThought } from '../../application/ports/cpuPlayer'
import { loadDeepKernel } from './deepKernel'

export interface CpuWorkerAnswer extends CpuThought {
  /** 指せる手がなければ null */
  readonly choice: CpuChoice | null
}

const kernelReady = loadDeepKernel()

self.onmessage = async ({ data }: MessageEvent<CpuRequest>) => {
  // レベル 1〜10 の読みは使わないので、待たない
  if (data.thinking.deep) await kernelReady
  self.postMessage(thinkOver(data) satisfies CpuWorkerAnswer)
}

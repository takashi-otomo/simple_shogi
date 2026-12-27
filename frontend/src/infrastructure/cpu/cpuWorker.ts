/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { answerCpuRequest } from '../../application/cpuThinking'
import type { CpuRequest } from '../../application/ports/cpuPlayer'

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  self.postMessage(answerCpuRequest(data, Math.random))
}

/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { chooseMove } from '../../domain/cpu/chooseMove'
import type { CpuRequest } from '../../application/ports/cpuPlayer'

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  self.postMessage(chooseMove(data.position, Math.random, data.thinking, data.past))
}

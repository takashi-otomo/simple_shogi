/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { chooseMove } from '../../domain/cpu/chooseMove'
import type { CpuRequest } from '../../application/ports/cpuPlayer'

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  const { position, thinking, past, stopAfterMs } = data
  const deadline = stopAfterMs === undefined ? Infinity : performance.now() + stopAfterMs
  const isTimeUp = () => performance.now() >= deadline
  self.postMessage(chooseMove(position, Math.random, { ...thinking, isTimeUp }, past))
}

/** Web Worker の中で動く、CPU の思考。1 つの依頼に 1 つの答えを返す */
import { chooseMove } from '../../domain/cpu/chooseMove'
import { isHopeless } from '../../domain/cpu/resign'
import type { CpuRequest } from '../../application/ports/cpuPlayer'

self.onmessage = ({ data }: MessageEvent<CpuRequest>) => {
  const { position, thinking, past, resign, stopAfterMs } = data
  const deadline = stopAfterMs === undefined ? Infinity : performance.now() + stopAfterMs
  const isTimeUp = () => performance.now() >= deadline
  const command = chooseMove(position, Math.random, { ...thinking, isTimeUp }, past)
  const hopeless = command && isHopeless(position, command, { ...resign, isTimeUp })
  self.postMessage(hopeless ? 'resign' : command)
}

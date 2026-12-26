import type { CpuPlayer, CpuRequest } from '../../application/ports/cpuPlayer'
import type { MoveCommand } from '../../domain/shogi/moveCommand'
import { createWorkerTask } from './workerTask'

const createBrowserWorker = () =>
  new Worker(new URL('./cpuWorker.ts', import.meta.url), { type: 'module' })

/** Web Worker で考える CPU */
export function createWorkerCpuPlayer(createWorker: () => Worker = createBrowserWorker): CpuPlayer {
  const ask = createWorkerTask<CpuRequest, MoveCommand>(createWorker, (data) => {
    if (!data) throw new Error('CPU に指せる手がありません')
    return data as MoveCommand
  })
  return {
    // 対局の状態には Worker に渡さなくてよいものもあるので、要るものだけを送る
    choose: ({ position, past, thinking, stopAfterMs }, signal) =>
      ask(
        {
          position,
          past: { positionHistory: past.positionHistory, kifu: past.kifu },
          thinking,
          stopAfterMs
        },
        signal
      )
  }
}

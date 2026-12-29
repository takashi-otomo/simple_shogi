import type {
  CpuChoice,
  CpuPlayer,
  CpuRequest,
  CpuThought
} from '../../application/ports/cpuPlayer'
import type { CpuWorkerAnswer } from './cpuWorker'
import { createWorkerTask } from './workerTask'

const createBrowserWorker = () =>
  new Worker(new URL('./cpuWorker.ts', import.meta.url), { type: 'module' })

type Answer = CpuThought & { choice: CpuChoice }

/** Web Worker で考える CPU */
export function createWorkerCpuPlayer(createWorker: () => Worker = createBrowserWorker): CpuPlayer {
  const ask = createWorkerTask<CpuRequest, Answer>(createWorker, (data) => {
    const { choice, score, stoppedAt } = data as CpuWorkerAnswer
    if (!choice) throw new Error('CPU に指せる手がありません')
    return { choice, score, stoppedAt }
  })
  return {
    // 対局の状態には Worker に渡さなくてよいものもあるので、要るものだけを送る
    choose: async ({ position, past, thinking, resign, stopAfterMs, seed }, signal, onThought) => {
      const { choice, ...thought } = await ask(
        {
          position,
          past: { positionHistory: past.positionHistory, kifu: past.kifu },
          thinking,
          resign,
          stopAfterMs,
          seed
        },
        signal
      )
      onThought?.(thought)
      return choice
    }
  }
}

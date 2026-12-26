import type { PositionAnalyst } from '../../application/ports/positionAnalyst'
import type { Evaluation } from '../../domain/cpu/analysis'
import type { Position } from '../../domain/shogi/types'
import { createWorkerTask } from './workerTask'

const createBrowserWorker = () =>
  new Worker(new URL('./analysisWorker.ts', import.meta.url), { type: 'module' })

/** Web Worker で形勢を調べる */
export function createWorkerPositionAnalyst(
  createWorker: () => Worker = createBrowserWorker
): PositionAnalyst {
  return {
    analyze: createWorkerTask<Position, Evaluation>(createWorker, (data) => data as Evaluation)
  }
}

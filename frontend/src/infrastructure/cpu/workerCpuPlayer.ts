import type { CpuPlayer, CpuRequest } from '../../application/ports/cpuPlayer'
import type { MoveCommand } from '../../domain/shogi/moveCommand'

/** 答えが返らないときに諦めるまでの時間 */
const TIMEOUT_MS = 30_000

const createBrowserWorker = () =>
  new Worker(new URL('./cpuWorker.ts', import.meta.url), { type: 'module' })

/**
 * Web Worker で考える CPU。
 * 読んでいる途中の Worker は依頼を受け取れないので、中止するときは Worker ごと捨て、次の依頼で作り直す
 */
export function createWorkerCpuPlayer(createWorker: () => Worker = createBrowserWorker): CpuPlayer {
  let worker: Worker | null = null

  const discard = () => {
    worker?.terminate()
    worker = null
  }

  return {
    choose({ position, past, thinking }: CpuRequest, signal) {
      return new Promise<MoveCommand>((resolve, reject) => {
        const finish = (settle: () => void) => {
          clearTimeout(timer)
          signal.removeEventListener('abort', onAbort)
          settle()
        }
        const fail = (message: string) =>
          finish(() => {
            discard()
            reject(new Error(message))
          })
        const onAbort = () => fail('CPU の思考を中止しました')
        const timer = setTimeout(() => fail('CPU の思考が終わりません'), TIMEOUT_MS)

        signal.addEventListener('abort', onAbort)
        if (signal.aborted) return onAbort()
        try {
          const current = (worker ??= createWorker())
          current.onmessage = ({ data }: MessageEvent<MoveCommand | null>) =>
            data ? finish(() => resolve(data)) : fail('CPU に指せる手がありません')
          current.onerror = () => fail('CPU の思考を動かせません')
          // 対局の状態には Worker に渡さなくてよいものもあるので、要るものだけを送る
          current.postMessage({
            position,
            past: { positionHistory: past.positionHistory, kifu: past.kifu },
            thinking
          } satisfies CpuRequest)
        } catch {
          fail('CPU の思考を始められません')
        }
      })
    }
  }
}

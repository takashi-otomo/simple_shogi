/** 答えが返らないときに諦めるまでの時間 */
const TIMEOUT_MS = 30_000

/**
 * Web Worker に 1 つずつ計算を頼む関数を作る。
 * 計算の途中の Worker は次の依頼を受け取れないので、中止・失敗したら Worker ごと捨て、次の依頼で作り直す。
 * read は返ってきた値を確かめる関数で、例外を投げると失敗として扱う
 */
export function createWorkerTask<Request, Answer>(
  createWorker: () => Worker,
  read: (data: unknown) => Answer
): (request: Request, signal: AbortSignal) => Promise<Answer> {
  let worker: Worker | null = null

  const discard = () => {
    worker?.terminate()
    worker = null
  }

  return (request, signal) =>
    new Promise<Answer>((resolve, reject) => {
      const finish = (settle: () => void) => {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
        settle()
      }
      const fail = (error: Error) =>
        finish(() => {
          discard()
          reject(error)
        })
      const onAbort = () => fail(new Error('CPU の計算を中止しました'))
      const timer = setTimeout(() => fail(new Error('CPU の計算が終わりません')), TIMEOUT_MS)

      signal.addEventListener('abort', onAbort)
      if (signal.aborted) return onAbort()
      try {
        const current = (worker ??= createWorker())
        current.onmessage = ({ data }: MessageEvent<unknown>) => {
          try {
            const answer = read(data)
            finish(() => resolve(answer))
          } catch (error) {
            fail(error as Error)
          }
        }
        current.onerror = () => fail(new Error('CPU の計算を動かせません'))
        current.postMessage(request)
      } catch {
        fail(new Error('CPU の計算を始められません'))
      }
    })
}

/// <reference types="vite/client" />
/**
 * CPU を、USI のソフトとして動かす入り口（#263）。
 * 考えている間も命令を受け取れるように、考えるのは別のスレッドにまかせる。
 * 標準出力には USI の返事だけを書き、記録は標準エラーに書く
 */
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'
import kernelUrl from '../../src/infrastructure/cpu/deepSearch.wasm?url'
import { installDeepKernel } from '../../src/infrastructure/cpu/deepKernel'
import { createSession, type ThinkReply, type ThinkRequest } from './session'
import { chooseReply } from './think'

/** 何番目の依頼まで止めたか。考えているスレッドは命令を受け取れないので、共有のメモリで伝える */
type StopFlag = Int32Array<SharedArrayBuffer>

interface Job {
  readonly id: number
  readonly request: ThinkRequest
}

interface Answer {
  readonly id: number
  readonly reply: ThinkReply
}

function startThinker() {
  const stopped: StopFlag = new Int32Array(new SharedArrayBuffer(4))
  let worker: Worker | null = null
  let id = 0

  const startWorker = (): Worker => {
    const started = new Worker(fileURLToPath(import.meta.url), { workerData: stopped })
    // 前の対局の答えが遅れて届くことがあるので、待つ側が番号で見分ける。その分、受け手が増える
    started.setMaxListeners(0)
    started.once('error', () => (worker = null))
    return started
  }

  return (request: ThinkRequest) => {
    const job: Job = { id: (id += 1), request }
    const thinker = (worker ??= startWorker())
    const reply = new Promise<ThinkReply>((resolve, reject) => {
      const onMessage = (answer: Answer) => {
        if (answer.id !== job.id) return
        thinker.off('message', onMessage)
        thinker.off('error', reject)
        resolve(answer.reply)
      }
      thinker.on('message', onMessage)
      thinker.once('error', reject)
    })
    thinker.postMessage(job)
    return { reply, stop: () => void Atomics.store(stopped, 0, job.id) }
  }
}

if (isMainThread) {
  const input = createInterface({ input: process.stdin })
  const receive = createSession({
    send: (line) => process.stdout.write(`${line}\n`),
    note: (line) => process.stderr.write(`${line}\n`),
    think: startThinker()
  })
  input.on('line', (line) => {
    receive(line)
    if (line.trim() === 'quit') process.exit(0)
  })
  // 画面が先に終わったら、一緒に終わる
  input.on('close', () => process.exit(0))
} else {
  installDeepKernel(new WebAssembly.Module(Buffer.from(kernelUrl.split(',')[1], 'base64')))
  const stopped = workerData as StopFlag
  parentPort?.on('message', ({ id, request }: Job) => {
    const reply = chooseReply(request, Math.random, () => Atomics.load(stopped, 0) >= id)
    const answer: Answer = { id, reply }
    parentPort?.postMessage(answer)
  })
}

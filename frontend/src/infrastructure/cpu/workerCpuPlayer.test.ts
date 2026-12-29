import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGame } from '../../domain/game/game'
import { createWorkerCpuPlayer } from './workerCpuPlayer'

class FakeWorker {
  onmessage: ((event: { data: unknown }) => void) | null = null
  onerror: (() => void) | null = null
  postMessage = vi.fn()
  terminate = vi.fn()
}

const game = createGame()
const request = {
  position: game.position,
  past: game,
  thinking: { depth: 1, quiescence: false },
  resign: { plies: 1, maxNodes: 1 }
}
const MOVE = { kind: 'drop', pieceType: 'gold', to: { row: 1, col: 1 } }

describe('createWorkerCpuPlayer', () => {
  let workers: FakeWorker[]
  const player = () =>
    createWorkerCpuPlayer(() => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker as unknown as Worker
    })

  beforeEach(() => {
    workers = []
    vi.useFakeTimers()
  })
  afterEach(() => vi.useRealTimers())

  it('局面と対局の履歴を渡し、返ってきた手を返す。Worker は使い回す', async () => {
    const cpu = player()
    for (let i = 0; i < 2; i += 1) {
      const chosen = cpu.choose(request, new AbortController().signal)
      workers[0].onmessage?.({ data: { choice: MOVE, score: 120 } })
      await expect(chosen).resolves.toEqual(MOVE)
    }
    expect(workers).toHaveLength(1)
    expect(workers[0].postMessage).toHaveBeenLastCalledWith({
      position: game.position,
      past: { positionHistory: game.positionHistory, kifu: [] },
      thinking: request.thinking,
      resign: request.resign
    })
    expect(vi.getTimerCount()).toBe(0)
  })

  it('読みの点と、読むのをやめた所を、答えの前に知らせる', async () => {
    const cpu = player()
    const onThought = vi.fn()
    for (const score of [120, null]) {
      const chosen = cpu.choose(request, new AbortController().signal, onThought)
      workers[0].onmessage?.({ data: { choice: MOVE, score, stoppedAt: 3 } })
      await chosen
    }
    expect(onThought.mock.calls).toEqual([
      [{ score: 120, stoppedAt: 3 }],
      [{ score: null, stoppedAt: 3 }]
    ])
  })

  it('投了の答えも、そのまま返す', async () => {
    const chosen = player().choose(request, new AbortController().signal)
    workers[0].onmessage?.({ data: { choice: 'resign', score: null } })
    await expect(chosen).resolves.toBe('resign')
  })

  it('中止すると Worker を捨て、次の依頼で作り直す', async () => {
    const cpu = player()
    const controller = new AbortController()
    const chosen = cpu.choose(request, controller.signal)
    controller.abort()
    await expect(chosen).rejects.toThrow('中止')
    expect(workers[0].terminate).toHaveBeenCalled()

    void cpu.choose(request, new AbortController().signal)
    expect(workers).toHaveLength(2)
  })

  it.each<[string, (worker: FakeWorker) => void]>([
    ['Worker のエラー', (worker) => worker.onerror?.()],
    ['指せる手がない', (worker) => worker.onmessage?.({ data: { choice: null, score: null } })],
    ['答えが返らない', () => vi.advanceTimersByTime(30_000)]
  ])('失敗したら知らせて Worker を捨てる: %s', async (_, happen) => {
    const chosen = player().choose(request, new AbortController().signal)
    happen(workers[0])
    await expect(chosen).rejects.toThrow()
    expect(workers[0].terminate).toHaveBeenCalled()
  })

  it('Worker を作れない環境でも、例外ではなく失敗した Promise を返す', async () => {
    const cpu = createWorkerCpuPlayer(() => {
      throw new Error('Worker is not defined')
    })
    await expect(cpu.choose(request, new AbortController().signal)).rejects.toThrow()
  })
})

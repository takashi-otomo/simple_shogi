import { describe, expect, it, vi } from 'vitest'
import { replayMoveCodes } from '../domain/game/replay'
import { analyzeGame } from './analyzeGame'

const { positions } = replayMoveCodes(['7776', '3334'])

describe('analyzeGame', () => {
  it('0 手目から 1 局面ずつ順に調べ、進み具合を知らせる', async () => {
    let running = 0
    const analyze = vi.fn(async () => {
      expect(++running).toBe(1)
      await Promise.resolve()
      running -= 1
      return { score: analyze.mock.calls.length }
    })
    const onProgress = vi.fn()
    const signal = new AbortController().signal
    await expect(analyzeGame(positions, { analyze }, signal, onProgress)).resolves.toEqual([
      { score: 1 },
      { score: 2 },
      { score: 3 }
    ])
    expect(analyze.mock.calls.map(([position]: unknown[]) => position)).toEqual(positions)
    expect(onProgress.mock.calls).toEqual([[1], [2], [3]])
  })

  it('中止したら、残りの局面を調べない', async () => {
    const controller = new AbortController()
    const analyze = vi.fn(async () => {
      controller.abort()
      return { score: 0 }
    })
    const onProgress = vi.fn()
    await expect(
      analyzeGame(positions, { analyze }, controller.signal, onProgress)
    ).rejects.toThrow()
    expect(analyze).toHaveBeenCalledTimes(1)
    expect(onProgress).not.toHaveBeenCalled()
  })
})

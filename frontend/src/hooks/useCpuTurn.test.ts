import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CpuChoice, CpuPlayer, CpuRequest } from '../application/ports/cpuPlayer'
import { createBrowserServices } from '../composition/browserServices'
import { listLegalMoves } from '../domain/cpu/legalMoves'
import type { CpuLevel } from '../domain/cpu/levels'
import type { CpuSelection } from '../domain/settings/types'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import { CPU_MIN_WAIT_MS } from '../application/cpuTurnTime'
import { useGameController } from './useGameController'

/** 依頼を記録し、答えるときを試験の側で決める CPU */
function fakeCpu() {
  const calls: {
    request: CpuRequest
    signal: AbortSignal
    answer(choice: CpuChoice): void
    fail(): void
  }[] = []
  const player: CpuPlayer = {
    choose: (request, signal) =>
      new Promise((resolve, reject) => {
        calls.push({ request, signal, answer: resolve, fail: () => reject(new Error('失敗')) })
      })
  }
  return { player, calls }
}

function renderController(
  humanSide: 'sente' | 'gote' | 'random',
  random = () => 0,
  {
    level = 3,
    style = 'random',
    mainSeconds = 0
  }: { level?: CpuLevel; style?: CpuSelection['style']; mainSeconds?: number } = {}
) {
  const { player, calls } = fakeCpu()
  const services = { ...createBrowserServices(), cpu: player, random }
  const { result } = renderHook(() => useGameController(services))
  const cpu = { ...DEFAULT_SETTINGS.cpu, level, style, side: humanSide } as const
  const timeControl = { mainSeconds, byoyomiSeconds: 0 }
  act(() =>
    result.current.start({ ...DEFAULT_SETTINGS, opponent: 'cpu', mode: 'free', cpu, timeControl })
  )
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const firstMove = () => listLegalMoves(result.current.session.game.position)[0]
  const moves = () => result.current.session.game.kifu.length
  const play = (from: [number, number], to: [number, number]) =>
    act(() => {
      result.current.dispatch({ type: 'SELECT_SQUARE', square: { row: from[0], col: from[1] } })
      result.current.dispatch({ type: 'SELECT_SQUARE', square: { row: to[0], col: to[1] } })
    })
  return { result, calls, wait, firstMove, moves, play }
}

describe('useCpuTurn', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('人が後手なら、始めるとすぐ CPU が考え、最短の間をおいて指す', async () => {
    const { calls, wait, firstMove, moves } = renderController('gote')
    expect(calls).toHaveLength(1)
    calls[0].answer(firstMove())
    await wait(CPU_MIN_WAIT_MS - 1)
    expect(moves()).toBe(0)
    await wait(1)
    expect(moves()).toBe(1)
    expect(calls).toHaveLength(1)
  })

  it('人が先手なら、人が指してから考える', () => {
    const { calls, play } = renderController('sente', () => 0, { level: 7, style: 'yagura' })
    expect(calls).toHaveLength(0)
    play([6, 2], [5, 2])
    expect(calls).toHaveLength(1)
    expect(calls[0].request.past.kifu).toHaveLength(1)
    expect(calls[0].request.thinking.style).toBe('yagura')
  })

  it('振り駒の結果で手番が決まる', () => {
    expect(renderController('random', () => 0.2).calls).toHaveLength(0)
    expect(renderController('random', () => 0.8).calls).toHaveLength(1)
  })

  it('CPU が投了したら、最短の間をおいて人の勝ちで終わる', async () => {
    const { result, calls, wait, play } = renderController('sente')
    play([6, 2], [5, 2])
    calls[0].answer('resign')
    await wait(CPU_MIN_WAIT_MS - 1)
    expect(result.current.session.game.status).toBe('playing')
    await wait(1)
    expect(result.current.session.game).toMatchObject({
      status: 'finished',
      result: { winner: 'sente', endReason: 'resign' }
    })
  })

  it.each(['RESIGN', 'RESET', 'UNDO'] as const)(
    '考えている途中の %s で中止し、遅れて届いた手は指さない',
    async (type) => {
      const { result, calls, wait, firstMove, moves, play } = renderController('sente')
      play([6, 2], [5, 2])
      const late = firstMove()
      act(() => result.current.dispatch({ type }))
      expect(calls[0].signal.aborted).toBe(true)
      const before = moves()
      calls[0].answer(late)
      await wait(CPU_MIN_WAIT_MS * 2)
      expect(moves()).toBe(before)
    }
  )

  it('思考が動かなければ、簡単な読みで代わりに指して知らせる', async () => {
    const { result, calls, wait, moves } = renderController('gote')
    calls[0].fail()
    await wait(CPU_MIN_WAIT_MS)
    expect(moves()).toBe(1)
    expect(result.current.session.notice).toEqual({ kind: 'cpuFallback' })
  })

  it('強いレベルには、残り時間から決めた時間で切り上げさせる。考えている間に時計が進んでも頼み直さない', async () => {
    const { calls, wait } = renderController('gote', () => 0, { level: 9, mainSeconds: 300 })
    expect(calls[0].request.stopAfterMs).toBe(5970)
    expect(calls[0].request.thinking.longer).toBeDefined()
    await wait(3000)
    expect(calls).toHaveLength(1)
  })

  it('弱いレベルが時間を使い切ると、人の勝ちで終わる', async () => {
    const { result, calls, wait } = renderController('gote', () => 0, { mainSeconds: 300 })
    expect(calls[0].request.stopAfterMs).toBeUndefined()
    await wait(300_500)
    expect(result.current.session.game).toMatchObject({
      status: 'finished',
      result: { winner: 'gote', endReason: 'timeout' }
    })
    expect(calls[0].signal.aborted).toBe(true)
    expect(result.current.history.records[0]).toMatchObject({
      winner: 'gote',
      endReason: 'timeout'
    })
  })
})

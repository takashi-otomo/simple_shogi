import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CpuPlayer, CpuRequest } from '../application/ports/cpuPlayer'
import { WHOLE_CAST } from '../test/bulletin'
import { createBrowserServices } from '../composition/browserServices'
import { listLegalMoves } from '../domain/cpu/legalMoves'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import type { WatchSpeed } from '../domain/settings/types'
import { saveWinsUpTo } from '../test/storyProgress'
import { useGameController } from './useGameController'

function renderWatch(speed: WatchSpeed = 'normal') {
  const calls: { request: CpuRequest; signal: AbortSignal }[] = []
  // すぐに最初の合法手を答える CPU
  const player: CpuPlayer = {
    choose: (request, signal) => {
      calls.push({ request, signal })
      return Promise.resolve(listLegalMoves(request.position)[0])
    }
  }
  saveWinsUpTo()
  const save = vi.fn()
  const services = {
    ...createBrowserServices(),
    cpu: player,
    settings: { load: () => DEFAULT_SETTINGS, save }
  }
  const { result } = renderHook(() => useGameController(services, WHOLE_CAST))
  act(() =>
    result.current.start({
      ...DEFAULT_SETTINGS,
      opponent: 'watch',
      handicap: 'six',
      timeControl: { mainSeconds: 300, byoyomiSeconds: 0 },
      watch: { ...DEFAULT_SETTINGS.watch, speed }
    })
  )
  const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const moves = () => result.current.session.game.kifu.length
  const watch = () => result.current.watch!
  return { result, calls, save, wait, moves, watch }
}

const setHidden = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

describe('観戦の進み方', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it.each([
    ['slow', 3000],
    ['normal', 1500],
    ['fast', 700]
  ] as const)('速さ %s では、%i ミリ秒ごとに両方の CPU が指す', async (speed, ms) => {
    const { wait, moves } = renderWatch(speed)
    await wait(ms - 1)
    expect(moves()).toBe(0)
    await wait(1)
    expect(moves()).toBe(1)
    await wait(ms)
    expect(moves()).toBe(2)
  })

  it('平手・持ち時間なしで始める', () => {
    const { result } = renderWatch()
    expect(result.current.session.game.handicap).toBeNull()
    expect(result.current.clock.limits).toBeNull()
  })

  it('速さを変えると保存し、次の手から変わる。ほかの設定は残す', async () => {
    const { wait, moves, watch, save } = renderWatch()
    act(() => watch().onChangeSpeed('fast'))
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        handicap: 'six',
        watch: expect.objectContaining({ speed: 'fast' })
      })
    )
    await wait(1500)
    expect(moves()).toBe(1)
    await wait(700)
    expect(moves()).toBe(2)
  })

  it('一時停止すると考えるのもやめ、1 手ずつ進められ、再開できる', async () => {
    const { wait, moves, watch, calls } = renderWatch()
    act(() => watch().onTogglePause())
    expect(calls[0].signal.aborted).toBe(true)
    await wait(10_000)
    expect(moves()).toBe(0)

    act(() => watch().onStep())
    await wait(0)
    expect(moves()).toBe(1)
    await wait(10_000)
    expect(moves()).toBe(1)

    act(() => watch().onTogglePause())
    await wait(1500)
    expect(moves()).toBe(2)
  })

  it('画面が隠れている間は指さず、戻ったら続ける', async () => {
    const { wait, moves, calls } = renderWatch()
    setHidden(true)
    expect(calls[0].signal.aborted).toBe(true)
    await wait(10_000)
    expect(moves()).toBe(0)
    setHidden(false)
    await wait(1500)
    expect(moves()).toBe(1)
  })

  it('次の観戦は、一時停止していない状態で始まる', () => {
    const { result, watch } = renderWatch()
    act(() => watch().onTogglePause())
    act(() => result.current.dispatch({ type: 'RESET' }))
    expect(result.current.watch).toBeNull()
    act(() => result.current.start({ ...DEFAULT_SETTINGS, opponent: 'watch' }))
    expect(result.current.session.game.status).toBe('playing')
  })
})

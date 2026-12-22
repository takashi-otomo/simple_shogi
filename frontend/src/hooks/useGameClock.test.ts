import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameStatus } from '../domain/game/types'
import type { Player } from '../domain/shogi/types'
import type { TimeControl } from '../domain/clock/types'
import { useGameClock } from './useGameClock'

interface Props {
  status: GameStatus
  turn: Player
}

const ZERO = { elapsed: 0, sente: 0, gote: 0, currentThink: 0, limits: null, timedOut: null }

function renderClock(initialProps: Props = { status: 'idle', turn: 'sente' }) {
  return renderHook(({ status, turn }: Props) => useGameClock(status, turn), { initialProps })
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** idle で描画してから対局を始める */
function startGame() {
  const hook = renderClock()
  hook.rerender({ status: 'playing', turn: 'sente' })
  return hook
}

describe('useGameClock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 10, 12, 0, 0))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('開始前', () => {
    it('すべて 0', () => {
      const { result } = renderClock()
      expect(result.current).toEqual(ZERO)
    })

    it('idle のまま時間が経っても 0', () => {
      const { result } = renderClock()
      advance(10_000)
      expect(result.current).toEqual(ZERO)
    })

    it('開始時刻は playing になった時点', () => {
      const { result, rerender } = renderClock()
      advance(10_000)
      rerender({ status: 'playing', turn: 'sente' })
      expect(result.current).toEqual(ZERO)
      advance(2000)
      expect(result.current.elapsed).toBe(2)
    })

    it('最初から playing で描画しても計測する', () => {
      const { result } = renderClock({ status: 'playing', turn: 'sente' })
      advance(3000)
      expect(result.current).toMatchObject({ elapsed: 3, sente: 0, gote: 0, currentThink: 3 })
    })
  })

  describe('対局中', () => {
    it('1 秒ごとに経過時間と現在の考慮時間が進む。合計にはまだ加算しない', () => {
      const { result } = startGame()
      advance(1000)
      expect(result.current).toMatchObject({ elapsed: 1, sente: 0, gote: 0, currentThink: 1 })
      advance(4000)
      expect(result.current).toMatchObject({ elapsed: 5, sente: 0, gote: 0, currentThink: 5 })
    })

    it('秒は切り捨てる', () => {
      const { result } = startGame()
      advance(1999)
      expect(result.current.elapsed).toBe(1)
      expect(result.current.currentThink).toBe(1)
    })

    it('tick の回数ではなく Date.now() の差分で計算する', () => {
      const { result } = startGame()
      // タイマーが間引かれて時刻だけが進んだ状況
      vi.setSystemTime(Date.now() + 60_000)
      advance(1000)
      expect(result.current.elapsed).toBe(61)
      expect(result.current.currentThink).toBe(61)
    })
  })

  describe('手番交代', () => {
    it('直前の手番の考慮秒を合計に足し、currentThink を 0 にする', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'gote' })
      expect(result.current).toMatchObject({ elapsed: 5, sente: 5, gote: 0, currentThink: 0 })

      advance(3000)
      expect(result.current).toMatchObject({ elapsed: 8, sente: 5, gote: 0, currentThink: 3 })
    })

    it('手番ごとの合計が積み上がる', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'gote' })
      advance(3000)
      rerender({ status: 'playing', turn: 'sente' })
      expect(result.current).toMatchObject({ elapsed: 8, sente: 5, gote: 3, currentThink: 0 })

      advance(2000)
      rerender({ status: 'playing', turn: 'gote' })
      expect(result.current).toMatchObject({ elapsed: 10, sente: 7, gote: 3, currentThink: 0 })
    })

    it('同じ props で再描画しても加算しない', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'sente' })
      expect(result.current).toMatchObject({ elapsed: 5, sente: 0, gote: 0, currentThink: 5 })
    })
  })

  it('合計は ms で積み上げ、端数を切り捨てで失わない', () => {
    const { result, rerender } = startGame()
    advance(1600)
    rerender({ status: 'playing', turn: 'gote' })
    advance(1000)
    rerender({ status: 'playing', turn: 'sente' })
    advance(1600)
    rerender({ status: 'playing', turn: 'gote' })
    expect(result.current.sente).toBe(3)
  })

  it('終局した最初の描画から確定した時間を返す', () => {
    const seen: number[] = []
    const { rerender } = renderHook(
      ({ status }: { status: GameStatus }) => {
        const clock = useGameClock(status, 'sente')
        if (status === 'finished') seen.push(clock.sente)
        return clock
      },
      { initialProps: { status: 'playing' as GameStatus } }
    )
    advance(5500)
    rerender({ status: 'finished' })
    expect(seen[0]).toBe(5)
  })

  describe('終局', () => {
    it('投了（手番が変わらない）: 手番側に最後の考慮秒を足して止める', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'gote' })
      advance(4000)
      rerender({ status: 'finished', turn: 'gote' })
      const final = { elapsed: 9, sente: 5, gote: 4, currentThink: 0 }
      expect(result.current).toMatchObject(final)

      advance(10_000)
      expect(result.current).toMatchObject(final)
    })

    it('詰み（手番交代と同時に終局）: 指した側に最後の考慮秒を足す', () => {
      const { result, rerender } = startGame()
      advance(7000)
      rerender({ status: 'finished', turn: 'gote' })
      const final = { elapsed: 7, sente: 7, gote: 0, currentThink: 0 }
      expect(result.current).toMatchObject(final)

      advance(10_000)
      expect(result.current).toMatchObject(final)
    })

    it('終局後に再描画しても二重に加算しない', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'finished', turn: 'sente' })
      advance(3000)
      rerender({ status: 'finished', turn: 'sente' })
      expect(result.current).toMatchObject({ elapsed: 5, sente: 5, gote: 0, currentThink: 0 })
    })
  })

  describe('リセット', () => {
    it('終局後に idle になるとすべて 0 に戻る', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'finished', turn: 'sente' })
      rerender({ status: 'idle', turn: 'sente' })
      expect(result.current).toEqual(ZERO)
    })

    it('対局中に idle になってもすべて 0 に戻り、進まない', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'gote' })
      advance(2000)
      rerender({ status: 'idle', turn: 'sente' })
      expect(result.current).toEqual(ZERO)
      advance(5000)
      expect(result.current).toEqual(ZERO)
    })

    it('次の対局は前の対局の時間を引き継がない', () => {
      const { result, rerender } = startGame()
      advance(5000)
      rerender({ status: 'playing', turn: 'gote' })
      advance(2000)
      rerender({ status: 'idle', turn: 'sente' })
      advance(30_000)
      rerender({ status: 'playing', turn: 'sente' })
      advance(3000)
      expect(result.current).toMatchObject({ elapsed: 3, sente: 0, gote: 0, currentThink: 3 })
    })
  })

  describe('持ち時間', () => {
    interface LimitedProps extends Props {
      timeControl?: TimeControl
    }
    const renderLimited = (timeControl?: TimeControl) =>
      renderHook(
        ({ status, turn, timeControl }: LimitedProps) => useGameClock(status, turn, timeControl),
        { initialProps: { status: 'playing', turn: 'sente', timeControl } as LimitedProps }
      )

    it('時間制限なしでは limits と timedOut が null', () => {
      const { result } = renderLimited({ mainSeconds: 0, byoyomiSeconds: 0 })
      advance(5000)
      expect(result.current.limits).toBeNull()
      expect(result.current.timedOut).toBeNull()
    })

    it('持ち時間が手番側から減り、200ms ごとに更新される', () => {
      const { result } = renderLimited({ mainSeconds: 60, byoyomiSeconds: 0 })
      expect(result.current.limits?.sente.mainLeft).toBe(60)
      advance(1200)
      expect(result.current.limits?.sente.mainLeft).toBe(59)
      expect(result.current.limits?.gote.mainLeft).toBe(60)
    })

    it('切れ負け: 使い切ると timedOut に手番側が入り、終局で null に戻る', () => {
      const tc = { mainSeconds: 10, byoyomiSeconds: 0 }
      const { result, rerender } = renderLimited(tc)
      advance(9800)
      expect(result.current.timedOut).toBeNull()
      advance(200)
      expect(result.current.timedOut).toBe('sente')
      rerender({ status: 'finished', turn: 'sente', timeControl: tc })
      expect(result.current.timedOut).toBeNull()
    })

    it('手番交代後は前の人の持ち時間が確定して残る', () => {
      const tc = { mainSeconds: 60, byoyomiSeconds: 0 }
      const { result, rerender } = renderLimited(tc)
      advance(5000)
      rerender({ status: 'playing', turn: 'gote', timeControl: tc })
      advance(2000)
      expect(result.current.limits?.sente.mainLeft).toBe(55)
      expect(result.current.limits?.gote.mainLeft).toBe(58)
    })

    it('秒読み: 手番ごとに満タンから始まる', () => {
      const tc = { mainSeconds: 0, byoyomiSeconds: 10 }
      const { result, rerender } = renderLimited(tc)
      advance(7000)
      expect(result.current.limits?.sente).toMatchObject({ byoyomiLeft: 3, inByoyomi: true })
      expect(result.current.timedOut).toBeNull()
      rerender({ status: 'playing', turn: 'gote', timeControl: tc })
      advance(1000)
      rerender({ status: 'playing', turn: 'sente', timeControl: tc })
      expect(result.current.limits?.sente.byoyomiLeft).toBe(10)
      advance(10_000)
      expect(result.current.timedOut).toBe('sente')
    })
  })

  it('アンマウントでタイマーを解除する', () => {
    const { unmount } = startGame()
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardMove, KifuEntry } from '../domain/shogi/types'
import { FLIP_MS, useFlip, useLatestMove } from './useFlip'

const move = (promote: boolean): BoardMove => ({
  kind: 'move',
  player: 'sente',
  from: { row: 7, col: 1 },
  to: { row: 1, col: 7 },
  piece: { type: 'bishop', owner: 'sente', promoted: false },
  promote,
  captured: null
})
const entry = (promote: boolean): KifuEntry => ({
  move: move(promote),
  notation: '',
  forcedPromotion: false,
  check: false
})

describe('useLatestMove', () => {
  it('1 手進んだときだけ、その手を返す', () => {
    const [a, b, c] = [entry(true), entry(false), entry(true)]
    const { result, rerender } = renderHook(({ kifu }) => useLatestMove(kifu), {
      initialProps: { kifu: [a] }
    })
    expect(result.current).toBeNull()
    rerender({ kifu: [a, b] })
    expect(result.current).toBe(b.move)
    rerender({ kifu: [a, b] })
    expect(result.current).toBe(b.move)
    // 待った
    rerender({ kifu: [a] })
    expect(result.current).toBeNull()
    // 離れた所へ進む・初めからやり直す
    rerender({ kifu: [a, b, c] })
    expect(result.current).toBeNull()
    rerender({ kifu: [] })
    expect(result.current).toBeNull()
  })
})

describe('useFlip', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

  it('成った手を、待つ時間と裏返る時間のあいだだけ返す', () => {
    const promoted = move(true)
    const { result } = renderHook(() => useFlip(promoted, true, 400))
    expect(result.current).toEqual({ square: promoted.to, before: promoted.piece, delayMs: 400 })
    wait(400 + FLIP_MS - 1)
    expect(result.current).not.toBeNull()
    wait(1)
    expect(result.current).toBeNull()
  })

  it('成らない手では返さない。切っていた間の手は、後で「あり」にしても裏返さない', () => {
    expect(renderHook(() => useFlip(move(false), true, 0)).result.current).toBeNull()
    const promoted = move(true)
    const { result, rerender } = renderHook(({ enabled }) => useFlip(promoted, enabled, 0), {
      initialProps: { enabled: false }
    })
    expect(result.current).toBeNull()
    wait(FLIP_MS)
    rerender({ enabled: true })
    expect(result.current).toBeNull()
  })
})

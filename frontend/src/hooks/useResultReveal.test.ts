import { act, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GameResult } from '../domain/game/game'
import { useResultReveal } from './useResultReveal'

const MATE: GameResult = { winner: 'sente', endReason: 'checkmate' }
const RESIGN: GameResult = { winner: 'sente', endReason: 'resign' }

interface Props {
  result: GameResult | null
  arriving?: boolean
  animates?: boolean
}

const setup = (initialProps: Props) =>
  renderHook(
    ({ result, arriving = false, animates = true }: Props) =>
      useResultReveal(result, arriving, animates),
    { initialProps }
  )

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

describe('useResultReveal', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('終局していなければ出さない', () => {
    expect(setup({ result: null }).result.current).toBe(false)
  })

  it('詰みは、駒が着いてから 1 秒おいて出す', () => {
    const view = setup({ result: null })
    view.rerender({ result: MATE, arriving: true })
    advance(5000)
    expect(view.result.current).toBe(false)

    view.rerender({ result: MATE, arriving: false })
    advance(999)
    expect(view.result.current).toBe(false)
    advance(1)
    expect(view.result.current).toBe(true)
  })

  it.each([
    ['クリック', () => fireEvent.click(document.body)],
    ['キー操作', () => fireEvent.keyDown(document.body, { key: 'a' })]
  ])('待っている間の%sで、すぐに出す', (_name, operate) => {
    const view = setup({ result: MATE, arriving: true })
    act(() => void operate())
    expect(view.result.current).toBe(true)
  })

  it.each(['Enter', ' '])(
    '「%s」で出したときは、移ったフォーカス先のボタンが押されないように既定の動きを止める',
    (key) => {
      setup({ result: MATE })
      let allowed = true
      act(() => {
        allowed = fireEvent.keyDown(document.body, { key })
      })
      expect(allowed).toBe(false)
    }
  )

  it('詰み以外は、すぐに出す', () => {
    expect(setup({ result: RESIGN, arriving: true }).result.current).toBe(true)
  })

  it('「動き」がなしなら、すぐに出す', () => {
    expect(setup({ result: MATE, animates: false }).result.current).toBe(true)
  })

  it('端末が動きを減らす設定なら、すぐに出す', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    expect(setup({ result: MATE, arriving: true }).result.current).toBe(true)
  })
})

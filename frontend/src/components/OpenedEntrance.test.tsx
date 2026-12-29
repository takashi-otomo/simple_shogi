import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { SCENE_MS } from '../presentation/scenes'
import { ENTRANCE_DELAY_MS, OpenedEntrance } from './OpenedEntrance'

const kumakichi = komorebiMember('kumakichi')
const entrance = () => screen.queryByTestId('opened-entrance')
const kind = () => entrance()!.querySelector('[data-scene]')!.getAttribute('data-scene')
const show = (enabled = true) =>
  render(<OpenedEntrance character={kumakichi} enabled={enabled} random={() => 0} />)
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('OpenedEntrance', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('結果を見せてから出し、終わると消える。次は違う登場にする', () => {
    const { unmount } = show()
    expect(entrance()).not.toBeInTheDocument()
    pass(ENTRANCE_DELAY_MS)
    const first = kind()
    pass(SCENE_MS.koma)
    expect(entrance()).not.toBeInTheDocument()
    unmount()
    show()
    pass(ENTRANCE_DELAY_MS)
    expect(kind()).not.toBe(first)
  })

  it('始まる前に押したら出さない', () => {
    show()
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    pass(ENTRANCE_DELAY_MS)
    expect(entrance()).not.toBeInTheDocument()
  })

  it('「動き なし」と、端末の「動きを減らす」では出さない', () => {
    show(false)
    pass(ENTRANCE_DELAY_MS)
    expect(entrance()).not.toBeInTheDocument()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    show()
    pass(ENTRANCE_DELAY_MS)
    expect(entrance()).not.toBeInTheDocument()
  })
})

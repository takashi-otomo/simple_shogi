import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { SCENE_MS } from '../presentation/scenes'
import { ENTRANCE_DELAY_MS, OpenedEntrance } from './OpenedEntrance'

const kumakichi = komorebiMember('kumakichi')
const entrance = () => screen.queryByTestId('opened-entrance')
const kind = () => entrance()!.querySelector('[data-scene]')!.getAttribute('data-scene')
const show = (enabled = true) =>
  render(<OpenedEntrance opened={kumakichi} enabled={enabled} random={() => 0} />)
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

  it('負けた相手が立ち去ってから、次の相手が登場する。押すと 1 つずつ飛ばす', () => {
    render(
      <OpenedEntrance
        leaving={komorebiMember('ginta')}
        opened={kumakichi}
        enabled
        random={() => 0}
      />
    )
    pass(ENTRANCE_DELAY_MS)
    expect(kind()).toBe('leave')
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(entrance()).toHaveTextContent('モヘイ')
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    expect(entrance()).not.toBeInTheDocument()
  })

  it('次の相手が開かなければ、立ち去るだけ。全身の絵がない相手は、立ち去らない', () => {
    const { unmount } = render(
      <OpenedEntrance leaving={komorebiMember('ginta')} opened={null} enabled random={() => 0} />
    )
    pass(ENTRANCE_DELAY_MS)
    expect(kind()).toBe('leave')
    pass(SCENE_MS.leave)
    expect(entrance()).not.toBeInTheDocument()
    unmount()
    const suyon = STORIES['girls-school'].members.find(({ id }) => id === 'suyon')!
    render(<OpenedEntrance leaving={suyon} opened={null} enabled random={() => 0} />)
    pass(ENTRANCE_DELAY_MS)
    expect(entrance()).not.toBeInTheDocument()
  })

  it('次の相手が後から届いたら、立ち去ったあとに続けて登場する', () => {
    const scene = (opened: typeof kumakichi | null) => (
      <OpenedEntrance leaving={komorebiMember('ginta')} opened={opened} enabled random={() => 0} />
    )
    const { rerender } = render(scene(null))
    pass(ENTRANCE_DELAY_MS)
    rerender(scene(kumakichi))
    expect(kind()).toBe('leave')
    pass(SCENE_MS.leave)
    expect(entrance()).toHaveTextContent('モヘイ')
    pass(SCENE_MS.koma)
    expect(entrance()).not.toBeInTheDocument()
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

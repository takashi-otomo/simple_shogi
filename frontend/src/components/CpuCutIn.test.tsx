import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { KOMOREBI_TEXT } from '../presentation/stories/komorebi'
import { SCENE_MS, typing } from '../presentation/scenes'
import { CpuCutIn } from './CpuCutIn'

const cpu = { side: 'gote', level: 3, character: komorebiMember('ginta'), style: 'bougin' } as const
const GREETING = KOMOREBI_TEXT.characters.ginta.greeting
const TOTAL_MS = SCENE_MS.versus + typing(GREETING).total
const band = () => screen.queryByTestId('cpu-cut-in')

describe('CpuCutIn', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('左右の対決のあとに名乗り、終わると消える。読み上げない', () => {
    render(<CpuCutIn cpu={cpu} enabled />)
    expect(band()!.querySelector('[data-scene]')).toHaveAttribute('data-scene', 'versus')
    expect(band()).toHaveTextContent(`ギンタ${GREETING}`)
    expect(band()).toHaveAttribute('aria-hidden', 'true')
    act(() => vi.advanceTimersByTime(TOTAL_MS - 1))
    expect(band()).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1))
    expect(band()).not.toBeInTheDocument()
  })

  it.each(['pointerdown', 'keydown'])('%s ですぐに消える', (type) => {
    render(<CpuCutIn cpu={cpu} enabled />)
    act(() => void document.body.dispatchEvent(new Event(type, { bubbles: true })))
    expect(band()).not.toBeInTheDocument()
  })

  it('文字の音は、演出が終わってから鳴らし、消えたら止める', () => {
    const playSound = vi.fn()
    render(<CpuCutIn cpu={cpu} enabled playSound={playSound} />)
    act(() => vi.advanceTimersByTime(SCENE_MS.versus - 1))
    expect(playSound).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(playSound).toHaveBeenCalledExactlyOnceWith('letter')
    act(() => void document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })))
    act(() => vi.advanceTimersByTime(TOTAL_MS))
    expect(playSound).toHaveBeenCalledOnce()
  })

  it('同じ対局では 1 回だけで、次の対局では出し直す', () => {
    const { rerender } = render(<CpuCutIn cpu={cpu} enabled />)
    act(() => vi.advanceTimersByTime(TOTAL_MS))
    rerender(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).not.toBeInTheDocument()
    rerender(<CpuCutIn cpu={{ ...cpu }} enabled />)
    expect(band()).toBeInTheDocument()
  })

  it('相手がいなければ出さない', () => {
    render(<CpuCutIn cpu={null} enabled />)
    expect(band()).not.toBeInTheDocument()
  })

  it('「動き なし」では出さず、後で「あり」にしても出さない', () => {
    const { rerender } = render(<CpuCutIn cpu={cpu} enabled={false} />)
    expect(band()).not.toBeInTheDocument()
    act(() => vi.advanceTimersByTime(TOTAL_MS))
    rerender(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).not.toBeInTheDocument()
  })

  it('端末の「動きを減らす」設定では出さない', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).not.toBeInTheDocument()
  })
})

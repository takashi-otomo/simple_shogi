import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { KOMOREBI_TEXT } from '../presentation/stories/komorebi'
import { CpuCutIn, CUT_IN_MS } from './CpuCutIn'

const cpu = { side: 'gote', level: 3, character: komorebiMember('ginta'), style: 'bougin' } as const
const band = () => screen.queryByTestId('cpu-cut-in')

describe('CpuCutIn', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('名前と名乗りを出し、約 1.6 秒で消える。読み上げない', () => {
    render(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).toHaveTextContent(`ギンタ${KOMOREBI_TEXT.characters.ginta.greeting}`)
    expect(band()).toHaveAttribute('aria-hidden', 'true')
    act(() => vi.advanceTimersByTime(CUT_IN_MS - 1))
    expect(band()).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(1))
    expect(band()).not.toBeInTheDocument()
    expect(CUT_IN_MS).toBe(1600)
  })

  it('同じ対局では 1 回だけで、次の対局では出し直す', () => {
    const { rerender } = render(<CpuCutIn cpu={cpu} enabled />)
    act(() => vi.advanceTimersByTime(CUT_IN_MS))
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
    act(() => vi.advanceTimersByTime(CUT_IN_MS))
    rerender(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).not.toBeInTheDocument()
  })

  it('端末の「動きを減らす」設定では出さない', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(<CpuCutIn cpu={cpu} enabled />)
    expect(band()).not.toBeInTheDocument()
  })
})

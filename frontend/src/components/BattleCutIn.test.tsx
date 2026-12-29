import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CueKind } from '../application/battleMood'
import { STORIES } from '../domain/cpu/story'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { ARRIVAL_MS } from '../hooks/useArrival'
import { CUE_MS } from '../presentation/scenes'
import { EYES } from '../presentation/sceneEyes'
import { cueImage } from '../presentation/sceneImages'
import { BattleCutIn } from './BattleCutIn'

const ginta = komorebiMember('ginta')
const cutIn = () => screen.queryByTestId('battle-cut-in')
const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const view = (kind: CueKind | null, enabled = true) => (
  <BattleCutIn character={ginta} cue={kind && { kind }} enabled={enabled} />
)

describe('BattleCutIn', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it.each([
    ['check', '王手'],
    ['decisive', '勝負！'],
    ['mate', '……見えた']
  ] as const)('%s は、駒が着いてから「%s」を出し、終わると消える', (kind, word) => {
    render(view(kind))
    expect(cutIn()).not.toBeInTheDocument()
    pass(ARRIVAL_MS)
    expect(cutIn()).toHaveTextContent(word)
    pass(CUE_MS[kind])
    expect(cutIn()).not.toBeInTheDocument()
  })

  it('押すと消える。駒が着く前に押したら、出さない', () => {
    const { rerender } = render(view('check'))
    pass(ARRIVAL_MS)
    fireEvent.pointerDown(document.body)
    expect(cutIn()).not.toBeInTheDocument()
    rerender(view('check'))
    fireEvent.pointerDown(document.body)
    pass(ARRIVAL_MS)
    expect(cutIn()).not.toBeInTheDocument()
  })

  it('「動き なし」と、動きを減らす設定では出さない', () => {
    const { unmount } = render(view('check', false))
    pass(ARRIVAL_MS)
    expect(cutIn()).not.toBeInTheDocument()
    unmount()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    render(view('check'))
    pass(ARRIVAL_MS)
    expect(cutIn()).not.toBeInTheDocument()
  })

  it('こもれび町と文化祭の全員に、絵と目の位置がある', () => {
    for (const story of ['komorebi', 'girls-school'] as const)
      for (const member of STORIES[story].members) {
        expect(cueImage(member), member.id).toBeTruthy()
        expect(EYES[story][member.id], member.id).toBeDefined()
      }
  })
})

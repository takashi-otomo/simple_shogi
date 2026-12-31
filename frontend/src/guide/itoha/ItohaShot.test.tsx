import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GUIDE } from '../content'
import { ItohaShot } from './ItohaShot'
import { ITOHA_TALKS } from './talks'

const shot = GUIDE.sections[0].steps[0].shot!
const talk = ITOHA_TALKS[shot.id]
const bubble = () => screen.getByRole('group', { name: 'イトハの説明' })
/** 目で見える文（読み上げ用の全文は除く） */
const shown = () => bubble().querySelector('.itoha-talk__shown')!.textContent
const spoken = () => bubble().querySelector('[aria-live]')!.textContent
const lit = () =>
  Array.from(document.querySelectorAll('.itoha-shot__frame')).findIndex((f) =>
    f.matches('[data-lit="true"]')
  )
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('ItohaShot', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  it('はじめは、あいさつの全文を読める。枠はどれも光らない', () => {
    render(<ItohaShot shot={shot} talk={talk} animates />)
    expect(spoken()).toBe(talk.greeting.text)
    expect(lit()).toBe(-1)
  })

  it('「順に見る」で、①から順に進み、終わると枠を消して「もう一度」になる', () => {
    render(<ItohaShot shot={shot} talk={talk} animates />)
    fireEvent.click(screen.getByRole('button', { name: '▶ 順に見る' }))
    expect(lit()).toBe(0)
    expect(shown()).toBe('')
    // 読み上げには、はじめから全文を渡す
    expect(spoken()).toBe(talk.points[0].text)
    wait(1000)
    expect(talk.points[0].text.startsWith(shown()!)).toBe(true)
    expect(shown()).not.toBe('')
    for (let i = 0; i < 400 && lit() === 0; i++) wait(50)
    expect(lit()).toBe(1)
    for (let i = 0; i < 1200 && lit() !== -1; i++) wait(50)
    expect(lit()).toBe(-1)
    expect(shown()).toBe(talk.points[2].text)
    fireEvent.click(screen.getByRole('button', { name: '↻ もう一度' }))
    expect(lit()).toBe(0)
  })

  it('話している途中でも、「次へ」で次の番号へ進める', () => {
    render(<ItohaShot shot={shot} talk={talk} animates />)
    fireEvent.click(screen.getByRole('button', { name: '▶ 順に見る' }))
    fireEvent.click(screen.getByRole('button', { name: '次へ' }))
    expect(lit()).toBe(1)
  })

  it('吹き出しを押すと、全文が出る', () => {
    render(<ItohaShot shot={shot} talk={talk} animates />)
    fireEvent.click(screen.getByRole('button', { name: '▶ 順に見る' }))
    fireEvent.click(bubble())
    expect(shown()).toBe(talk.points[0].text)
  })

  it('凡例の番号を押すと、その番号だけを説明する', () => {
    render(<ItohaShot shot={shot} talk={talk} animates />)
    const legend = within(screen.getByRole('figure')).getByRole('list')
    fireEvent.click(within(legend).getByRole('button', { name: /^②/ }))
    expect(lit()).toBe(1)
    expect(spoken()).toBe(talk.points[1].text)
    wait(30_000)
    expect(lit()).toBe(-1)
    expect(spoken()).toBe(talk.points[1].text)
  })

  it('動きなしでは、全文がすぐに出て、押すたびに 1 つずつ進む', () => {
    render(<ItohaShot shot={shot} talk={talk} animates={false} />)
    expect(shown()).toBe(talk.greeting.text)
    fireEvent.click(screen.getByRole('button', { name: '▶ 順に見る' }))
    expect(shown()).toBe(talk.points[0].text)
    wait(30_000)
    expect(lit()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: '次へ' }))
    fireEvent.click(screen.getByRole('button', { name: '次へ' }))
    expect(lit()).toBe(2)
    expect(screen.getByRole('button', { name: '↻ もう一度' })).toBeInTheDocument()
  })

  it('途中で閉じても、あとからエラーにならない', () => {
    const { unmount } = render(<ItohaShot shot={shot} talk={talk} animates />)
    fireEvent.click(screen.getByRole('button', { name: '▶ 順に見る' }))
    unmount()
    expect(() => vi.advanceTimersByTime(30_000)).not.toThrow()
    expect(vi.getTimerCount()).toBe(0)
  })
})

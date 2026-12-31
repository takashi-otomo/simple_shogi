import { useRef, useState } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GUIDE } from '../content'
import { ItohaDock } from './ItohaDock'
import { ItohaPicture } from './ItohaPicture'
import { ITOHA_TALKS } from './talks'
import { GREETING, itohaTurn, type ItohaTurn } from './turns'

const shots = GUIDE.sections
  .flatMap(({ steps }) => steps)
  .flatMap(({ shot }) => (shot && ITOHA_TALKS[shot.id] ? [shot] : []))
const [first, second] = shots
const talk = ITOHA_TALKS[first.id]

/** 高さ 300 の本文に、高さ 200 の図が、上から 1000 と 3000 の所にある */
const TOPS: Record<string, number> = { [first.id]: 1000, [second.id]: 3000 }
let scrolled = 0
const rect = (top: number, height: number) => ({ top, height, bottom: top + height }) as DOMRect

function Guide({ animates = true }: { animates?: boolean }) {
  const body = useRef<HTMLDivElement>(null)
  const [turn, setTurn] = useState<ItohaTurn | null>(null)
  return (
    <>
      <div ref={body} data-testid="body">
        {shots.map((shot) => (
          <ItohaPicture
            key={shot.id}
            shot={shot}
            talk={ITOHA_TALKS[shot.id]}
            animates={animates}
            lit={turn?.id === shot.id ? turn.at : GREETING}
            onPick={(at) => setTurn(itohaTurn(shot.id, at, { reveals: true }))}
          />
        ))}
      </div>
      <ItohaDock body={body} animates={animates} turn={turn} onTurn={setTurn} />
    </>
  )
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const scrollTo = (top: number) => {
  scrolled = top
  fireEvent.scroll(screen.getByTestId('body'))
  wait(250)
}
const bubble = () => screen.queryByRole('group', { name: 'イトハの説明' })
/** 読み上げに渡す全文 */
const spoken = () => bubble()!.querySelector('[aria-live]')!.textContent
/** 目で見える文 */
const shown = () => bubble()!.querySelector('[aria-hidden] span')!.textContent
const lit = () =>
  [...document.querySelectorAll('[data-at]')]
    .filter((frame) => frame.matches('[data-lit="true"]'))
    .map((frame) => frame.closest('[data-itoha-shot]')!.getAttribute('data-itoha-shot'))
const waitFor = (done: () => boolean) => {
  for (let i = 0; i < 1500 && !done(); i++) wait(50)
  expect(done()).toBe(true)
}
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0])

describe('ItohaDock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    scrolled = 0
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const id = this.closest('[data-itoha-shot]')?.getAttribute('data-itoha-shot')
      if (!id) return rect(0, 300)
      const top = TOPS[id] - scrolled
      return this.hasAttribute('data-at') ? rect(top + 40, 20) : rect(top, 200)
    })
  })
  afterEach(() => void vi.useRealTimers())

  it('説明できる図が見えるまでは、黙っている', () => {
    render(<Guide />)
    wait(5000)
    expect(bubble()).toBeNull()
    expect(screen.getByRole('button', { name: 'イトハに説明してもらう' })).toBeInTheDocument()
  })

  it('図が見えたら自分から話し始め、① から最後まで進む', () => {
    render(<Guide />)
    scrollTo(950)
    expect(spoken()).toBe(talk.greeting.text)
    expect(lit()).toEqual([])
    for (const point of talk.points) {
      waitFor(() => spoken() === point.text)
      expect(lit()).toEqual([first.id])
    }
    waitFor(() => shown() === talk.points.at(-1)!.text)
    wait(30_000)
    expect(spoken()).toBe(talk.points.at(-1)!.text)
    press('もう一度')
    expect(spoken()).toBe(talk.points[0].text)
  })

  it('自動で進むときも、図を見ていれば、次の枠が見える所まで動かす。目を離していれば動かさない', () => {
    const scroll = vi.fn()
    Element.prototype.scrollBy = scroll
    render(<Guide />)
    // 図の下が 30 切れている
    scrollTo(870)
    waitFor(() => spoken() === talk.points[0].text)
    expect(scroll.mock.lastCall![0]).toMatchObject({ top: 30 })
    // 利用者が、枠の見えない所まで動かした
    scroll.mockClear()
    scrollTo(1070)
    waitFor(() => spoken() === talk.points[1].text)
    expect(scroll).not.toHaveBeenCalled()
  })

  it('スクロールしている間は、話し始めない', () => {
    render(<Guide />)
    scrolled = 950
    for (let i = 0; i < 10; i++) {
      fireEvent.scroll(screen.getByTestId('body'))
      wait(100)
      expect(bubble()).toBeNull()
    }
  })

  it('図から離れると黙り、次の図では、その図の説明を始める', () => {
    render(<Guide />)
    scrollTo(950)
    scrollTo(2000)
    expect(bubble()).toBeNull()
    expect(lit()).toEqual([])
    scrollTo(2950)
    expect(spoken()).toBe(ITOHA_TALKS[second.id].greeting.text)
  })

  it('一度説明した図に戻ったら、あいさつだけにして、押されるまで進まない', () => {
    render(<Guide />)
    scrollTo(950)
    scrollTo(2000)
    scrollTo(950)
    wait(60_000)
    expect(spoken()).toBe(talk.greeting.text)
    press('次へ')
    expect(spoken()).toBe(talk.points[0].text)
  })

  it('話している途中でも「次へ」で進める。吹き出しを押すと、全文が出る', () => {
    render(<Guide />)
    scrollTo(950)
    press('次へ')
    press('次へ')
    expect(spoken()).toBe(talk.points[1].text)
    expect(shown()).toBe('')
    fireEvent.click(bubble()!)
    expect(shown()).toBe(talk.points[1].text)
  })

  it('凡例の番号を押すと、その番号だけを説明する', () => {
    render(<Guide />)
    scrollTo(950)
    press(/^②/)
    wait(60_000)
    expect(spoken()).toBe(talk.points[1].text)
  })

  it('イトハを押すと黙り、もう一度押すまで、ほかの図でも話さない', () => {
    render(<Guide />)
    scrollTo(950)
    press('イトハの説明を閉じる')
    expect(bubble()).toBeNull()
    scrollTo(2950)
    expect(bubble()).toBeNull()
    press('イトハに説明してもらう')
    wait(250)
    expect(spoken()).toBe(ITOHA_TALKS[second.id].greeting.text)
  })

  it('説明できる図が見えていないときに押すと、次の図まで連れていく', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<Guide />)
    scrollTo(2000)
    press('イトハに説明してもらう')
    expect(scroll.mock.contexts[0]).toBe(document.querySelector(`[data-itoha-shot="${second.id}"]`))
  })

  it('動きなしでは、全文がすぐに出て、押すたびに 1 つずつ進む', () => {
    render(<Guide animates={false} />)
    scrollTo(950)
    expect(shown()).toBe(talk.greeting.text)
    wait(60_000)
    expect(spoken()).toBe(talk.greeting.text)
    press('次へ')
    expect(shown()).toBe(talk.points[0].text)
  })

  it('途中で閉じても、時計が残らない', () => {
    const { unmount } = render(<Guide />)
    scrollTo(950)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

import { useRef, useState } from 'react'
import type { GuideSpeed } from '../../application/ports/guideHelper'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GUIDE } from '../content'
import { FullbodyRig } from '../fullbody/FullbodyRig'
import { HelperDock } from './HelperDock'
import { HelperPicture } from './HelperPicture'
import { availableHelpers, HELPERS, nextHelper } from './helpers'
import { SHOT_FRAMES } from './shotFrames'
import { GREETING, helperTurn, TURN_IN_MS, TURN_OUT_MS, type HelperTurn } from './turns'

vi.mock('../fullbody/loadEngine', async (original) => ({
  ...(await original<typeof import('../fullbody/loadEngine')>()),
  hasPictures: () => true
}))

const { itoha, kyoko } = HELPERS

const PICTURES = ['start-dialog', 'drop-select']
const shots = GUIDE.sections
  .flatMap(({ steps }) => steps)
  .flatMap(({ shot, title }) => (shot && PICTURES.includes(shot.id) ? [{ ...shot, title }] : []))
const [first, second] = shots
const talk = itoha.talks[first.id]

/** 高さ 300 の本文に、高さ 200 の図が、上から 1000 と 3000 の所にある */
const TOPS: Record<string, number> = { [first.id]: 1000, [second.id]: 3000 }
let scrolled = 0
const rect = (top: number, height: number) => ({ top, height, bottom: top + height }) as DOMRect

function Guide({
  animates = true,
  speed = 'normal',
  beside = false,
  held = false
}: {
  animates?: boolean
  speed?: GuideSpeed
  beside?: boolean
  held?: boolean
}) {
  const body = useRef<HTMLDivElement>(null)
  const [turn, setTurn] = useState<HelperTurn | null>(null)
  const [helper, setHelper] = useState(itoha)
  const [resting, setResting] = useState(false)
  return (
    <>
      <div ref={body} data-testid="body">
        <video data-testid="video" />
        {shots.map((shot) => (
          <HelperPicture
            key={shot.id}
            shot={shot}
            frames={SHOT_FRAMES[shot.id]}
            animates={animates}
            lit={turn?.id === shot.id ? turn.at : GREETING}
            onPick={
              resting
                ? undefined
                : (at) => setTurn(helperTurn(helper, shot.id, at, { reveals: true }))
            }
          />
        ))}
      </div>
      <HelperDock
        helper={helper}
        other={nextHelper(availableHelpers({}), helper)}
        onChange={setHelper}
        beside={beside}
        resting={resting}
        onRest={setResting}
        body={body}
        stops={shots}
        animates={animates}
        speed={speed}
        held={held}
        onSettings={onSettings}
        turn={turn}
        onTurn={setTurn}
      />
    </>
  )
}

const onSettings = vi.fn()
const button = (name: string) => screen.getByRole('button', { name })
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const scrollTo = (top: number) => {
  scrolled = top
  fireEvent.scroll(screen.getByTestId('body'))
  wait(250)
}
const bubble = () => screen.queryByRole('group', { name: /の説明$/ })
/** 読み上げに渡す全文 */
const spoken = () => bubble()!.querySelector('[aria-live]')!.textContent
/** 目で見える文 */
const shown = () => bubble()!.querySelector('[aria-hidden] span')!.textContent
const lit = () =>
  [...document.querySelectorAll('[data-at]')]
    .filter((frame) => frame.matches('[data-lit="true"]'))
    .map((frame) => frame.closest('[data-helper-shot]')!.getAttribute('data-helper-shot'))
const waitFor = (done: () => boolean) => {
  for (let i = 0; i < 1500 && !done(); i++) wait(50)
  expect(done()).toBe(true)
}
/** 回る途中で入れ替わるまで待つ */
const change = (name: string) => {
  press(`案内役を${name}に交代`)
  wait(TURN_OUT_MS)
}
const press = (name: string | RegExp) => fireEvent.click(screen.getAllByRole('button', { name })[0])

describe('HelperDock', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    scrolled = 0
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element
    ) {
      const id = this.closest('figure')
        ?.querySelector('[data-helper-shot]')
        ?.getAttribute('data-helper-shot')
      if (!id) return rect(0, 300)
      const top = TOPS[id] - scrolled
      if (this.closest('figcaption')) return rect(top + 200, 60)
      return this.hasAttribute('data-at') ? rect(top + 40, 20) : rect(top, 200)
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
    onSettings.mockClear()
  })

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
  })

  it('最後の番号から「次へ」を押すと、次の図へ移って説明する。最後の図からは、最初の図へ戻る', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<Guide />)
    scrollTo(950)
    for (const { text } of talk.points) {
      press('次へ')
      expect(spoken()).toBe(text)
    }
    const nextTalk = itoha.talks[second.id]
    press('次へ')
    expect(scroll.mock.contexts[0]).toBe(
      document.querySelector(`[data-helper-shot="${second.id}"]`)
    )
    expect(spoken()).toBe(nextTalk.greeting.text)
    scrollTo(2950)
    for (const { text } of nextTalk.points) waitFor(() => spoken() === text)
    press('最初の図へ')
    expect(spoken()).toBe(talk.greeting.text)
  })

  it('自動で進むときも、図を見ていれば、次の枠と凡例が見える所まで動かす。目を離していれば動かさない', () => {
    const scroll = vi.fn()
    Element.prototype.scrollBy = scroll
    render(<Guide />)
    // 図の下が 30 切れ、その下に凡例（60）が隠れている。余白の 14 も足す
    scrollTo(870)
    waitFor(() => spoken() === talk.points[0].text)
    expect(scroll.mock.lastCall![0]).toMatchObject({ top: 104 })
    // 利用者が、枠の見えない所まで動かした
    scroll.mockClear()
    scrollTo(1070)
    waitFor(() => spoken() === talk.points[1].text)
    expect(scroll).not.toHaveBeenCalled()
  })

  it('枠が前の番号の所から滑っている途中でも、行き先が見える所まで動かす', () => {
    const scroll = vi.fn()
    Element.prototype.scrollBy = scroll
    render(<Guide />)
    scrollTo(950)
    press('次へ')
    // 本文（300）より大きい図。枠の見た目の位置は、まだ前の番号の所（本文の中）にある
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (this: Element) {
      if (this.hasAttribute('data-at')) return rect(100, 20)
      if (this.closest('figcaption')) return rect(900, 60)
      return this.hasAttribute('data-helper-shot') ? rect(-1000, 1800) : rect(0, 300)
    })
    press('次へ')
    const { top } = document.querySelector<HTMLElement>('[data-at="1"]')!.style
    const goal = -1000 + (parseFloat(top) / 100) * 1800
    expect(goal).toBeLessThan(0)
    expect(scroll.mock.lastCall![0].top).toBeCloseTo(goal - 14)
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
    expect(spoken()).toBe(itoha.talks[second.id].greeting.text)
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

  describe('話している人が分かる吹き出し', () => {
    const name = () => document.querySelector('.helper-dock__name')

    it('話している人の名前を出し、交代すると替わる', () => {
      render(<Guide />)
      expect(name()).toBeNull()
      scrollTo(950)
      expect(name()!.textContent).toBe(itoha.name)
      press(`案内役を${kyoko.name}に交代`)
      wait(TURN_OUT_MS + TURN_IN_MS)
      expect(name()!.textContent).toBe(kyoko.name)
    })

    it('話している間だけ印が動き、止めたときと、話し終えて待つときは止まる', () => {
      render(<Guide />)
      scrollTo(950)
      const speaking = () => bubble()!.dataset.speaking
      expect(speaking()).toBe('true')
      press('止める')
      expect(speaking()).toBe('false')
      press('続ける')
      expect(speaking()).toBe('true')
      waitFor(() => shown() === talk.points.at(-1)!.text)
      wait(30_000)
      expect(speaking()).toBe('false')
    })
  })

  const controls = () => document.querySelector('.speech-controls')!

  describe('次の説明への促し', () => {
    const ahead = () => bubble()!.querySelector('.helper-dock__ahead')?.textContent
    /** 図の最後の番号まで進め、話し終えるまで待つ */
    const finish = ({ points }: typeof talk) => {
      points.forEach(() => press('次へ'))
      waitFor(() => shown() === points.at(-1)!.text)
      wait(1000)
    }

    it('図の説明を話し終えたら、行き先の名前を出し、「止める」の場所まで「次へ」を広げる', () => {
      render(<Guide />)
      scrollTo(950)
      expect(ahead()).toBeUndefined()
      talk.points.forEach(() => press('次へ'))
      expect(ahead()).toBeUndefined()
      waitFor(() => shown() === talk.points.at(-1)!.text)
      wait(1000)
      expect(ahead()).toBe(`次は${second.title}`)
      expect(controls()).toHaveAttribute('data-prompts', 'true')
      expect(screen.queryByRole('button', { name: '止める' })).toBeNull()
      expect(button('次へ')).toHaveTextContent('次へ')
      expect(button('次へ')).toHaveAccessibleDescription(`次は${second.title}`)
    })

    it('促している間は、吹き出しを押しても次の図へ進む', () => {
      render(<Guide />)
      scrollTo(950)
      finish(talk)
      fireEvent.click(bubble()!)
      expect(spoken()).toBe(itoha.talks[second.id].greeting.text)
      expect(ahead()).toBeUndefined()
      expect(button('止める')).toBeEnabled()
    })

    it('最後の図では、終わりを知らせる。吹き出しを押しても、最初の図へは戻らない', () => {
      render(<Guide />)
      scrollTo(2950)
      finish(itoha.talks[second.id])
      expect(ahead()).toBe('説明は、これで全部です')
      expect(controls()).toHaveAttribute('data-prompts', 'false')
      fireEvent.click(bubble()!)
      expect(spoken()).toBe(itoha.talks[second.id].points.at(-1)!.text)
      expect(button('最初の図へ')).toBeInTheDocument()
    })

    it('「動き なし」では、全文が出ているので、最後の番号に来たらすぐに出す', () => {
      render(<Guide animates={false} />)
      scrollTo(950)
      expect(ahead()).toBeUndefined()
      talk.points.forEach(() => press('次へ'))
      expect(ahead()).toBe(`次は${second.title}`)
    })
  })

  describe('説明の操作', () => {
    it('幅を取らないよう、文字を出さずに印だけを置き、名前は読み上げと説明に残す', () => {
      render(<Guide />)
      scrollTo(950)
      for (const name of ['前へ', '止める', '次へ']) {
        const button = screen.getByRole('button', { name })
        expect(button.textContent).toBe('')
        expect(button.title).toBe(name)
      }
    })

    describe('印の動き', () => {
      const animate = vi.fn<
        (frames: { transform: string[] }, timing: { duration: number }) => { cancel: () => void }
      >(() => ({ cancel: () => {} }))
      /** 動いた印のあるボタンの名前と、行き過ぎたときの形 */
      const moves = () =>
        animate.mock.contexts.map((mark, i) => [
          (mark as unknown as Element).closest('button')!.title,
          animate.mock.calls[i][0].transform[1]
        ])
      beforeEach(() => {
        animate.mockClear()
        Element.prototype.animate = animate as never
      })
      afterEach(() => {
        delete (Element.prototype as { animate?: unknown }).animate
      })

      it('押すと、進む向きへ弾む。0.4 秒を超えない', () => {
        render(<Guide />)
        scrollTo(950)
        press('次へ')
        press('前へ')
        press('止める')
        expect(moves()).toEqual([
          ['次へ', 'translate(5px, 0px) scale(1.25)'],
          ['前へ', 'translate(-5px, 0px) scale(1.25)'],
          ['続ける', 'translate(0px, 0px) scale(1.25)']
        ])
        animate.mock.calls.forEach(([, { duration }]) => expect(duration).toBeLessThanOrEqual(400))
      })

      it('自分から進まずに待つときだけ、「次へ」が 1 回弾んで知らせる', () => {
        render(<Guide speed="instant" />)
        scrollTo(950)
        wait(30_000)
        expect(moves()).toEqual([['次へ', 'translate(5px, 0px) scale(1.25)']])
      })

      it('「動き なし」では弾まない', () => {
        render(<Guide animates={false} />)
        scrollTo(950)
        press('次へ')
        wait(30_000)
        expect(animate).not.toHaveBeenCalled()
      })
    })

    it('「止める」で文字も次への移動も止まり、「続ける」で続きから出る', () => {
      render(<Guide />)
      scrollTo(950)
      waitFor(() => shown()!.length > 3)
      const before = shown()
      press('止める')
      wait(20000)
      expect(shown()).toBe(before)
      press('続ける')
      wait(400)
      expect(shown()!.length).toBeGreaterThan(before!.length)
      expect(spoken()!.startsWith(shown()!)).toBe(true)
      waitFor(() => spoken() === talk.points[0].text)
    })

    it('言い終えて次へ進むまでの間に止めても、進まない', () => {
      render(<Guide />)
      scrollTo(950)
      waitFor(() => shown() === talk.greeting.text)
      press('止める')
      wait(20000)
      expect(spoken()).toBe(talk.greeting.text)
      press('続ける')
      waitFor(() => spoken() === talk.points[0].text)
    })

    it('止めている間に吹き出しを押すと、全文を出したまま待つ', () => {
      render(<Guide />)
      scrollTo(950)
      wait(300)
      press('止める')
      fireEvent.click(bubble()!)
      expect(shown()).toBe(talk.greeting.text)
      wait(20000)
      expect(spoken()).toBe(talk.greeting.text)
      press('続ける')
      waitFor(() => spoken() === talk.points[0].text)
    })

    it('止めていても「次へ」で進み、次の説明は止まらずに話す', () => {
      render(<Guide />)
      scrollTo(950)
      press('止める')
      press('次へ')
      expect(spoken()).toBe(talk.points[0].text)
      expect(button('止める')).toBeEnabled()
      waitFor(() => shown() === talk.points[0].text)
    })

    it('「前へ」で 1 つ前の説明に戻る。図のはじめからは、前の図の最後へ。最初の説明では押せない', () => {
      render(<Guide />)
      scrollTo(950)
      expect(button('前へ')).toBeDisabled()
      press('次へ')
      press('次へ')
      press('前へ')
      expect(spoken()).toBe(talk.points[0].text)
      press('前へ')
      expect(spoken()).toBe(talk.greeting.text)
      talk.points.forEach(() => press('次へ'))
      press('次へ')
      expect(spoken()).toBe(itoha.talks[second.id].greeting.text)
      press('前へ')
      expect(spoken()).toBe(talk.points.at(-1)!.text)
    })

    it('名乗っている間は、「前へ」を押せない', () => {
      render(<Guide />)
      change('京子さん')
      expect(button('前へ')).toBeDisabled()
    })

    it('話し終えたら「止める」は押せない。場所は「次へ」が引き取る', () => {
      render(<Guide />)
      scrollTo(950)
      talk.points.forEach(() => press('次へ'))
      waitFor(() => controls().getAttribute('data-prompts') === 'true')
      expect(controls().querySelector('.speech-controls__pause')).toBeDisabled()
      expect(button('前へ')).toBeEnabled()
    })
  })

  describe('文字の速さ', () => {
    /** 最初の説明を言い終えるまでの時間 */
    const secondsFor = (speed: GuideSpeed) => {
      const { unmount } = render(<Guide speed={speed} />)
      scrollTo(950)
      let ms = 0
      for (; shown() !== talk.greeting.text && ms < 60000; ms += 20) wait(20)
      unmount()
      scrolled = 0
      return ms
    }

    it('ゆっくりは長く、はやいは短くかかる', () => {
      const normal = secondsFor('normal')
      expect(secondsFor('slow') / normal).toBeCloseTo(1.6, 0)
      expect(secondsFor('slow')).toBeGreaterThan(normal * 1.4)
      expect(secondsFor('fast')).toBeLessThan(normal * 0.6)
    })

    it('口も、文字と同じ速さで動かす', () => {
      const speak = vi.fn()
      const rig = { act() {}, look() {}, speak, hush() {}, destroy() {} }
      vi.spyOn(itoha, 'createRig').mockReturnValue(rig)
      render(<Guide speed="fast" />)
      scrollTo(950)
      expect(speak).toHaveBeenLastCalledWith(talk.greeting.yomi, 0.5)
    })

    it('一度に出すときは、全文をすぐに出し、「次へ」を押すまで進まない', () => {
      render(<Guide speed="instant" />)
      scrollTo(950)
      expect(shown()).toBe(talk.greeting.text)
      wait(20000)
      expect(spoken()).toBe(talk.greeting.text)
      expect(button('止める')).toBeDisabled()
      press('次へ')
      expect(shown()).toBe(talk.points[0].text)
    })

    it('一度に出すときも、名乗ったあとに図の説明へ移れる', () => {
      render(<Guide speed="instant" />)
      change('京子さん')
      wait(2000)
      scrollTo(950)
      expect(spoken()).toBe(kyoko.talks[first.id].greeting.text)
    })

    it('設定を開いている間は止まり、閉じると、選び直した速さで続きを話す', () => {
      const { rerender } = render(<Guide />)
      scrollTo(950)
      waitFor(() => shown()!.length > 3)
      const before = shown()
      rerender(<Guide held />)
      wait(20000)
      expect(shown()).toBe(before)
      rerender(<Guide held speed="instant" />)
      expect(shown()).toBe(talk.greeting.text)
      rerender(<Guide held speed="slow" />)
      expect(shown()).toBe(before)
      rerender(<Guide speed="slow" />)
      waitFor(() => spoken() === talk.points[0].text)
    })
  })

  it('歯車で設定を開く。黙っている間も押せて、休んでいる間はない', () => {
    render(<Guide />)
    press('案内役の設定')
    expect(onSettings).toHaveBeenCalledOnce()
    press('案内役を休ませる')
    expect(screen.queryByRole('button', { name: '案内役の設定' })).toBeNull()
  })

  it('案内役が話す凡例には、どれにも話す印を付ける', () => {
    const { container } = render(<Guide />)
    const legends = [...container.querySelectorAll('.helper-shot__legend')]
    expect(legends.length).toBeGreaterThan(0)
    for (const legend of legends) {
      expect(legend.querySelector('.helper-shot__talk')).toHaveAttribute('aria-hidden', 'true')
      expect(legend).toHaveAccessibleDescription('案内役が説明します')
    }
  })

  describe('次の番号へ移るとき', () => {
    const slides = vi.fn()
    beforeEach(() => {
      slides.mockClear()
      Element.prototype.animate = function (...args) {
        slides((this as Element).className, ...args)
        return { cancel: () => {} } as Animation
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'animate')
    })

    it('図の枠と凡例のハイライトが、前の番号の所から滑って移る', () => {
      render(<Guide />)
      press(/^①/)
      expect(slides).not.toHaveBeenCalled()
      press(/^②/)
      expect(slides.mock.calls.map(([name]) => name)).toEqual([
        'helper-shot__frame',
        'helper-shot__frame',
        'helper-shot__highlight'
      ])
      for (const [, , { duration, delay = 0 }] of slides.mock.calls)
        expect(duration + delay).toBeLessThanOrEqual(400)
      const [from, to] = slides.mock.calls[0][1]
      const [a, b] = SHOT_FRAMES[first.id]
      expect(parseFloat(from.top)).toBeCloseTo((a.y / 900) * 100)
      expect(parseFloat(to.top)).toBeCloseTo((b.y / 900) * 100)
    })

    it('動きなしでは、滑らせずに移す', () => {
      render(<Guide animates={false} />)
      press(/^①/)
      press(/^②/)
      expect(slides).not.toHaveBeenCalled()
    })
  })

  it('凡例の番号を押すと、その番号だけを説明する', () => {
    render(<Guide />)
    scrollTo(950)
    press(/^②/)
    wait(60_000)
    expect(spoken()).toBe(talk.points[1].text)
    const marked = [...document.querySelectorAll('[data-at] .helper-shot__talk')]
    expect(marked.map((mark) => mark.closest('[data-at]')!.getAttribute('data-at'))).toEqual(['1'])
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
    expect(spoken()).toBe(itoha.talks[second.id].greeting.text)
  })

  it('説明できる図が見えていないときに押すと、次の図まで連れていく', () => {
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<Guide />)
    scrollTo(2000)
    press('イトハに説明してもらう')
    expect(scroll.mock.contexts[0]).toBe(
      document.querySelector(`[data-helper-shot="${second.id}"]`)
    )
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

  it('交代すると、図が見えていなくても名乗る。スクロールしても、名乗りは途中で切れない', () => {
    render(<Guide />)
    change('京子さん')
    expect(spoken()).toBe(kyoko.hello.text)
    scrollTo(500)
    expect(spoken()).toBe(kyoko.hello.text)
    waitFor(() => shown() === kyoko.hello.text)
    wait(30_000)
    expect(spoken()).toBe(kyoko.hello.text)
    // 名乗り終えてから図が見えたら、その人のことばで説明する
    scrollTo(950)
    expect(spoken()).toBe(kyoko.talks[first.id].greeting.text)
    expect(screen.getByRole('button', { name: '京子さんの説明を閉じる' })).toBeInTheDocument()
  })

  it('どんでん返しで回り、裏を向いたところで入れ替わる。回っている間は、続けて押しても 1 回だけ', () => {
    render(<Guide />)
    const stage = document.querySelector('.helper-dock__stage')!
    press('案内役を京子さんに交代')
    expect(stage).toHaveAttribute('data-turning', 'out')
    expect(screen.getByRole('button', { name: 'イトハに説明してもらう' })).toBeInTheDocument()
    press('案内役を京子さんに交代')
    wait(TURN_OUT_MS)
    expect(stage).toHaveAttribute('data-turning', 'in')
    expect(spoken()).toBe(kyoko.hello.text)
    press('案内役をイトハに交代')
    wait(TURN_IN_MS)
    expect(stage).not.toHaveAttribute('data-turning')
    expect(spoken()).toBe(kyoko.hello.text)
  })

  it('動きなしでは、回さずにすぐ入れ替わる', () => {
    render(<Guide animates={false} />)
    press('案内役を京子さんに交代')
    expect(document.querySelector('[data-turning]')).toBeNull()
    expect(spoken()).toBe(kyoko.hello.text)
  })

  it('図の説明中に交代すると、名乗ったあと、その図を ① から説明する', () => {
    render(<Guide />)
    scrollTo(950)
    change('京子さん')
    expect(spoken()).toBe(kyoko.hello.text)
    waitFor(() => spoken() === kyoko.talks[first.id].points[0].text)
    change('イトハ')
    expect(spoken()).toBe(itoha.hello.text)
  })

  it('黙らせたあとでも、交代すれば名乗る', () => {
    render(<Guide />)
    scrollTo(950)
    press('イトハの説明を閉じる')
    change('京子さん')
    expect(spoken()).toBe(kyoko.hello.text)
  })

  it('動きなしでも名乗り、「次へ」で図の説明に入る', () => {
    render(<Guide animates={false} />)
    scrollTo(950)
    change('京子さん')
    wait(5000)
    expect(shown()).toBe(kyoko.hello.text)
    press('次へ')
    expect(shown()).toBe(kyoko.talks[first.id].points[0].text)
  })

  it('途中で閉じても、時計が残らない', () => {
    const { unmount } = render(<Guide />)
    scrollTo(950)
    press('案内役を京子さんに交代')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  describe('動画の再生中', () => {
    let paused = true
    const video = () => screen.getByTestId('video')
    const setPaused = (now: boolean) => {
      paused = now
      fireEvent(video(), new Event(now ? 'pause' : 'play'))
    }
    beforeEach(() => {
      paused = true
      vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => setPaused(true))
    })

    it('案内役は黙り、動画を止めたら、見えている図を説明する', () => {
      render(<Guide />)
      scrollTo(1000)
      expect(bubble()).toBeInTheDocument()
      act(() => setPaused(false))
      expect(bubble()).toBeNull()
      scrollTo(3000)
      expect(bubble()).toBeNull()
      act(() => setPaused(true))
      wait(250)
      expect(spoken()).toBe(itoha.talks[second.id].greeting.text)
    })

    it('凡例を押して説明を頼むと、動画を止める', () => {
      render(<Guide />)
      act(() => setPaused(false))
      fireEvent.click(screen.getAllByRole('button', { name: /^① / })[0])
      expect(paused).toBe(true)
      expect(bubble()).toBeInTheDocument()
    })
  })

  describe('休ませる', () => {
    const call = () => screen.getByRole('button', { name: '案内役を呼ぶ' })
    const shade = () => document.querySelector<HTMLElement>('.helper-dock__portrait')!

    it('話の途中でも黙って影だけになり、図が見えても話さない', () => {
      render(<Guide />)
      scrollTo(950)
      expect(bubble()).toBeInTheDocument()
      press('案内役を休ませる')
      expect(bubble()).toBeNull()
      expect(document.querySelector('canvas')).toBeNull()
      expect(screen.queryByRole('button', { name: '案内役を京子さんに交代' })).toBeNull()
      scrollTo(3000)
      wait(5000)
      expect(bubble()).toBeNull()
    })

    it('影の形と読み上げの名前は、だれが休んでいても同じ', () => {
      render(<Guide />)
      const look = () => {
        press('案内役を休ませる')
        const stage = document.querySelector('.helper-dock__stage')!.innerHTML
        fireEvent.click(call())
        return stage
      }
      const before = look()
      change('京子さん')
      wait(2000)
      expect(look()).toBe(before)
    })

    it('電源の印は、休ませても同じボタンのまま残る', () => {
      render(<Guide />)
      const power = screen.getByRole('button', { name: '案内役を休ませる' })
      fireEvent.click(power)
      expect(call()).toBe(power)
      fireEvent.click(power)
      expect(power).toHaveAccessibleName('案内役を休ませる')
    })

    it('影を押しても呼び戻せる', () => {
      render(<Guide />)
      press('案内役を休ませる')
      fireEvent.click(shade())
      expect(spoken()).toBe(itoha.hello.text)
    })

    it('呼ぶと名乗り、図が見えていれば説明に入る', () => {
      render(<Guide />)
      scrollTo(950)
      press('案内役を休ませる')
      fireEvent.click(call())
      expect(document.querySelector('canvas')).toBeInTheDocument()
      expect(spoken()).toBe(itoha.hello.text)
      waitFor(() => spoken() === talk.points[0].text)
    })

    it('交代で回っている途中に休ませたら、交代しない', () => {
      render(<Guide />)
      press('案内役を京子さんに交代')
      press('案内役を休ませる')
      wait(2000)
      expect(call()).toBeInTheDocument()
      expect(bubble()).toBeNull()
    })
  })

  /** 全身の案内役に交代する */
  const callThird = () => {
    change('京子さん')
    wait(TURN_IN_MS)
    change('ナル')
    return document.querySelector('.helper-dock')!
  }

  it('全身の案内役は、ダイアログの外では、黙っても立ったまま。休むと消える', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    render(<Guide beside />)
    expect(document.querySelector('.helper-dock')).not.toHaveAttribute('data-stands')
    const dock = callThird()
    expect(dock).toHaveAttribute('data-stands', 'up')
    expect(dock).toHaveAttribute('data-beside', 'true')
    wait(TURN_IN_MS)
    press('ナルの説明を閉じる')
    expect(dock).toHaveAttribute('data-stands', 'up')
    press('案内役を休ませる')
    expect(dock).not.toHaveAttribute('data-beside')
  })

  it('外に立つ幅がなければ、全身の案内役が立つのは名乗る間だけ', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    render(<Guide />)
    const dock = callThird()
    expect(dock).toHaveAttribute('data-stands', 'up')
    waitFor(() => dock.getAttribute('data-stands') === 'in')
    scrollTo(950)
    expect(bubble()).not.toBeNull()
    expect(dock).toHaveAttribute('data-stands', 'in')
  })

  it('全身の案内役は、交代で消える前に、せりへ沈む', () => {
    vi.stubEnv('VITE_GUIDE_NARU', 'on')
    const leave = vi.spyOn(FullbodyRig.prototype, 'leave')
    render(<Guide />)
    change('京子さん')
    wait(TURN_IN_MS)
    change('ナル')
    wait(TURN_IN_MS)
    expect(leave).not.toHaveBeenCalled()
    press('案内役をイトハに交代')
    expect(leave).toHaveBeenCalledOnce()
  })
})

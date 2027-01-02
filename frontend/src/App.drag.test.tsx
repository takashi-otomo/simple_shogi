/** 駒と持ち駒を、ドラッグで動かす（#588） */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TsumeScreen } from './components/TsumeScreen'
import { RETURN_MS, SETTLE_MS } from './hooks/usePieceDrag'
import { makePosition } from './test/fixtures'
import { startMode } from './test/playMode'
import { renderApp } from './test/renderApp'
import { playingSession } from './test/sessions'

const cell = (name: string) =>
  within(screen.getByRole('grid', { name: '将棋盤' })).getByRole('button', { name })
const held = (name: string) =>
  within(screen.getByRole('region', { name: '先手の持ち駒' })).getByRole('button', { name })
/** ポインターに付いて動く駒 */
const dragged = () => document.querySelector<HTMLElement>('.drag-piece')
const wait = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

/** 両方の玉だけを置いた盤に、段（0〜8）ごとの駒を足す */
const rows = (extra: Record<number, string> = {}) =>
  Array.from(
    { length: 9 },
    (_, row) =>
      extra[row] ??
      { 0: '・ ・ ・ ・ v玉 ・ ・ ・ ・', 8: '・ ・ ・ ・ ^玉 ・ ・ ・ ・' }[row] ??
      '・ ・ ・ ・ ・ ・ ・ ・ ・'
  )

/** ポインターの真下にある要素。jsdom は配置を計算しないので、ここで決める */
let under: Element | null = null
const pointer = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' }

const press = (source: HTMLElement) =>
  fireEvent.pointerDown(source, { ...pointer, clientX: 0, clientY: 0 })
const moveTo = (target: Element | null, distance = 50) => {
  under = target
  fireEvent.pointerMove(window, { ...pointer, clientX: distance, clientY: 0 })
}
const release = () => fireEvent.pointerUp(window, { ...pointer, clientX: 50, clientY: 0 })
const drag = (source: HTMLElement, target: Element | null) => {
  press(source)
  moveTo(target)
  release()
}

beforeEach(() => {
  under = null
  document.elementFromPoint = () => under
})

const start = async () => {
  const user = userEvent.setup()
  renderApp()
  await startMode('human', user)
  return user
}

describe('盤の駒のドラッグ', () => {
  it('つかむと駒が付いてきて、行けるマスに印が出る。離すと、収まってから指す', async () => {
    await start()
    press(cell('７七 先手の歩'))
    expect(dragged()).toBeNull()
    moveTo(cell('７六'))
    expect(dragged()).toHaveAttribute('data-phase', 'held')
    expect(cell('７七 先手の歩')).toHaveAttribute('data-dragged', 'true')
    expect(cell('７六')).toHaveAttribute('data-state', 'hint')
    expect(cell('７六')).toHaveAttribute('data-over', 'mouse')
    release()
    expect(dragged()).toHaveAttribute('data-phase', 'settling')
    expect(cell('７七 先手の歩')).toBeInTheDocument()
    await wait(SETTLE_MS + 30)
    expect(cell('７六 先手の歩')).toBeInTheDocument()
    expect(dragged()).toBeNull()
  })

  it('わずかに動いただけなら、押したことにする。指では、マウスより大きく動くまで待つ', async () => {
    const user = await start()
    press(cell('７七 先手の歩'))
    moveTo(cell('７七 先手の歩'), 3)
    release()
    expect(dragged()).toBeNull()
    await user.click(cell('７七 先手の歩'))
    expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')

    const touch = { ...pointer, pointerType: 'touch' }
    fireEvent.pointerDown(cell('２七 先手の歩'), { ...touch, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(window, { ...touch, clientX: 9, clientY: 0 })
    expect(dragged()).toBeNull()
    fireEvent.pointerMove(window, { ...touch, clientX: 11, clientY: 0 })
    expect(dragged()).toHaveAttribute('data-touch', 'true')
  })

  it('行けないマスで離すと、指さずに戻り、選んだままにする', async () => {
    const user = await start()
    drag(cell('７七 先手の歩'), cell('５五'))
    expect(dragged()).toHaveAttribute('data-phase', 'returning')
    await wait(RETURN_MS + 30)
    expect(dragged()).toBeNull()
    expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')
    await user.click(cell('７六'))
    expect(cell('７六 先手の歩')).toBeInTheDocument()
  })

  it.each([
    ['盤の外で離す', () => drag(cell('７七 先手の歩'), null)],
    [
      'Esc を押す',
      () => {
        press(cell('７七 先手の歩'))
        moveTo(cell('７六'))
        fireEvent.keyDown(document.body, { key: 'Escape' })
        release()
      }
    ],
    [
      '端末が操作を打ち切る',
      () => {
        press(cell('７七 先手の歩'))
        moveTo(cell('７六'))
        fireEvent.pointerCancel(window, pointer)
      }
    ]
  ])('%s と、戻って、選ぶのもやめる', async (_, operate) => {
    await start()
    operate()
    expect(dragged()).toHaveAttribute('data-phase', 'returning')
    await wait(RETURN_MS + 30)
    expect(dragged()).toBeNull()
    expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'piece')
    expect(cell('７六')).toBeInTheDocument()
  })

  it('選んである駒をつかんでも、選んだままで動かせる', async () => {
    const user = await start()
    await user.click(cell('７七 先手の歩'))
    drag(cell('７七 先手の歩'), cell('７六'))
    await wait(SETTLE_MS + 30)
    expect(cell('７六 先手の歩')).toBeInTheDocument()
  })

  it('離した後に届くクリックでは、選び直さない', async () => {
    await start()
    drag(cell('７七 先手の歩'), cell('７七 先手の歩'))
    fireEvent.click(cell('７七 先手の歩'))
    expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')
  })

  it('相手の番の駒と、主なボタンでないボタンではつかめない', async () => {
    await start()
    press(cell('３三 後手の歩'))
    moveTo(cell('３四'))
    expect(dragged()).toBeNull()
    fireEvent.pointerDown(cell('７七 先手の歩'), { ...pointer, button: 2, clientX: 0, clientY: 0 })
    moveTo(cell('７六'))
    expect(dragged()).toBeNull()
  })

  it('成るかを選ぶ間は、駒を行き先で待たせる。選ぶと、駒音を 1 回鳴らして指す', async () => {
    const play = vi.fn()
    renderApp({
      services: { soundPlayer: { play } },
      initialSession: playingSession(
        makePosition({
          rows: rows({ 1: '・ ・ ・ ・ ・ ・ ・ v銀 ・', 7: '・ ^角 ・ ・ ・ ・ ・ ・ ・' })
        })
      )
    })
    drag(cell('８八 先手の角'), cell('２二 後手の銀'))
    await wait(SETTLE_MS + 30)
    expect(play).not.toHaveBeenCalled()
    expect(dragged()).toHaveAttribute('data-phase', 'waiting')
    const dialog = screen.getByRole('dialog', { name: '成りますか？' })
    await userEvent.click(within(dialog).getByRole('button', { name: '成る' }))
    expect(cell('２二 先手の馬')).toBeInTheDocument()
    expect(dragged()).toBeNull()
    expect(play).toHaveBeenCalledTimes(1)
  })

  it('「動き なし」では、離すとすぐに指す', async () => {
    const user = await start()
    await user.click(screen.getByRole('button', { name: '駒の動き' }))
    drag(cell('７七 先手の歩'), cell('７六'))
    expect(cell('７六 先手の歩')).toBeInTheDocument()
    expect(dragged()).toBeNull()
  })
})

describe('持ち駒のドラッグ', () => {
  it('つかむと枠の枚数が 1 枚減って見え、盤で離すと打つ', async () => {
    renderApp({
      initialSession: playingSession(makePosition({ rows: rows(), senteHand: { gold: 2 } }))
    })
    press(held('金 2枚'))
    moveTo(cell('５五'))
    expect(held('金 2枚').querySelectorAll('.piece')).toHaveLength(1)
    expect(cell('５五')).toHaveAttribute('data-over', 'mouse')
    release()
    await wait(SETTLE_MS + 30)
    expect(cell('５五 先手の金')).toBeInTheDocument()
    expect(held('金 1枚').querySelectorAll('.piece')).toHaveLength(1)
  })
})

it('詰将棋でも、持ち駒をドラッグで打てる', async () => {
  const user = userEvent.setup()
  render(
    <div className="app">
      <TsumeScreen
        clock={{ now: () => new Date(0) }}
        bestTimeRepository={{ load: () => ({}), save: () => {} }}
      />
    </div>
  )
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '始める' }))
  drag(held('金 1枚'), cell('２二'))
  await wait(SETTLE_MS + 30)
  expect(cell('２二 先手の金')).toBeInTheDocument()
  expect(dragged()).toBeNull()
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { morph } from './morph'

let from: HTMLElement
let to: HTMLElement

beforeEach(() => {
  document.body.innerHTML = '<div data-animates="true"><img id="from"><img id="to"></div>'
  from = document.querySelector('#from')!
  to = document.querySelector('#to')!
})

afterEach(() => {
  vi.unstubAllGlobals()
  Reflect.deleteProperty(document, 'startViewTransition')
})

/** 画面の切り替えに対応したブラウザ。名前の付き方を、切り替えの前と後で控える */
function stubTransition() {
  const names: string[][] = []
  const record = () =>
    names.push([from, to].map((el) => el.style.getPropertyValue('view-transition-name')))
  let finish = () => {}
  const start = vi.fn((update: () => void) => {
    record()
    update()
    record()
    return {
      ready: Promise.resolve(),
      finished: new Promise<void>((resolve) => (finish = resolve))
    }
  })
  Object.assign(document, { startViewTransition: start })
  return { start, names, finish: () => finish() }
}

describe('morph', () => {
  it('切り替えの前は元の絵、後は行き先の絵だけに名前を付け、終わったら外す', async () => {
    const { names, finish } = stubTransition()
    const update = vi.fn()
    morph(from, update, () => to)
    expect(update).toHaveBeenCalledOnce()
    expect(names).toEqual([
      ['opponent', ''],
      ['', 'opponent']
    ])
    finish()
    await vi.waitFor(() => expect(to.style.getPropertyValue('view-transition-name')).toBe(''))
  })

  it('行き先の絵がなくても、画面は切り替わる', () => {
    stubTransition()
    const update = vi.fn()
    morph(from, update, () => null)
    expect(update).toHaveBeenCalledOnce()
  })

  it('対応していないブラウザでは、すぐに切り替える', () => {
    const update = vi.fn()
    morph(from, update, () => to)
    expect(update).toHaveBeenCalledOnce()
  })

  it.each([
    ['元の絵がない', () => null],
    [
      '「動き」がなし',
      () => {
        from.parentElement!.dataset.animates = 'false'
        return from
      }
    ],
    [
      '端末が動きを減らす設定',
      () => {
        vi.stubGlobal('matchMedia', () => ({ matches: true }))
        return from
      }
    ]
  ])('%sときは、つなげずに切り替える', (_, prepare) => {
    const { start } = stubTransition()
    const update = vi.fn()
    morph(prepare(), update, () => to)
    expect(update).toHaveBeenCalledOnce()
    expect(start).not.toHaveBeenCalled()
  })
})

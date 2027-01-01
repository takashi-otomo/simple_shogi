import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Engine } from './engine'
import { FullbodyRig } from './FullbodyRig'

const calls: unknown[][] = []
const record =
  (name: string) =>
  (...args: unknown[]) =>
    void calls.push([name, ...args])
/** せりから出て、着地するまで待たせる */
let land = () => {}
const engine = {
  av: { views: {} },
  act: record('act'),
  point: record('point'),
  look: record('look'),
  speak: record('speak'),
  hush: record('hush'),
  setView: record('setView'),
  enter: (...args: unknown[]) => {
    calls.push(['enter', ...args])
    return new Promise<void>((resolve) => (land = resolve))
  },
  leave: record('leave'),
  setStill: record('setStill'),
  destroy: record('destroy')
} as unknown as Engine

const frame = document.createElement('i')
const canvas = () => {
  const box = document.createElement('div')
  return box.appendChild(document.createElement('canvas'))
}
const flush = () => new Promise((resolve) => setTimeout(resolve))
const create = vi.fn(() => Promise.resolve(engine))
const rig = (animates = true, load = () => Promise.resolve({ create })) =>
  new FullbodyRig(canvas(), animates, load)
const named = (name: string) => calls.filter(([called]) => called === name)

describe('FullbodyRig', () => {
  beforeEach(() => {
    calls.length = 0
    create.mockClear()
  })

  it('読み終わる前の指示は覚えておき、読めたら、いちばん新しいものを行う', async () => {
    const third = rig()
    third.look(frame)
    third.act('think')
    third.act('cheer')
    third.speak('こんにちわ。', 0.5)
    expect(calls).toEqual([])
    await flush()
    expect(named('look')).toEqual([['look', frame]])
    expect(named('act')).toEqual([['act', 'wave']])
    expect(named('speak')).toEqual([['speak', 'こんにちわ。', 0.5]])
  })

  it('読み終わる前に黙ったら、話し始めない', async () => {
    const third = rig()
    third.speak('こんにちわ。')
    third.hush()
    await flush()
    expect(named('speak')).toEqual([])
  })

  it('立っているときは、説明している所を手で指す。次の姿に移ったら、手を下ろす', async () => {
    const third = rig()
    await flush()
    third.stand(true)
    land()
    await flush()
    third.look(frame)
    third.act('point')
    expect(calls.at(-1)).toEqual(['point', frame])
    third.act('think')
    expect(calls.slice(-2)).toEqual([
      ['point', null],
      ['act', 'tilt']
    ])
  })

  it('せりから飛び出している間の身ぶりは、着地してから、いちばん新しいものを行う', async () => {
    const third = rig()
    await flush()
    third.stand(true)
    third.act('cheer')
    third.act('think')
    expect(named('act')).toEqual([])
    land()
    await flush()
    expect(named('act')).toEqual([['act', 'tilt']])
  })

  it('飛び出している途中で枠に戻ったら、前の着地は待たない', async () => {
    const third = rig()
    await flush()
    third.stand(true)
    const landed = land
    third.act('cheer')
    third.stand(false)
    landed()
    await flush()
    expect(named('act')).toEqual([])
    land()
    await flush()
    expect(named('act')).toEqual([['act', 'wave']])
  })

  it('バストアップのときは、腕が枠の外になるので、指さずに手を添える', async () => {
    const third = rig()
    await flush()
    third.look(frame)
    third.act('point')
    expect(calls.at(-1)).toEqual(['act', 'showR'])
  })

  it('はじめから立つときは、せりから飛び出す。枠に戻るときは、床の下へ沈んでから顔を出す', async () => {
    const third = rig()
    third.stand(true)
    await flush()
    third.stand(true)
    third.stand(false)
    expect(named('enter')).toEqual([
      ['enter', 'stand', { fresh: true }],
      ['enter', 'bust', { fresh: false }]
    ])
    expect(named('setView')).toEqual([])
  })

  it('交代するときは、せりへ沈む', async () => {
    const third = rig()
    await flush()
    third.leave()
    expect(calls.at(-1)).toEqual(['leave'])
  })

  it('動きを減らすときは、跳ばずに、すぐに替える', async () => {
    const still = rig(false)
    await flush()
    still.stand(true)
    expect(named('setStill')).toEqual([['setStill', true]])
    expect(calls.at(-1)).toEqual(['setView', 'stand', true])
    expect(named('enter')).toEqual([])
  })

  it('片付けるときは、床の穴と影を残さない。外れた canvas に高さが届いても、止まらない', async () => {
    const box = document.createElement('div')
    const canvas = box.appendChild(document.createElement('canvas'))
    const third = new FullbodyRig(canvas, true, () => Promise.resolve({ create }))
    third.stand(true)
    await flush()
    engine.onView!('stand')
    canvas.remove()
    expect(() => engine.onLift!(160)).not.toThrow()
    third.destroy()
    expect(box).not.toHaveAttribute('data-floor')
    expect(box.style.getPropertyValue('--lift')).toBe('')
  })

  it('床の下にいる間は穴、宙にいる間は影にし、高いほど影を小さくする', async () => {
    const box = document.createElement('div')
    const third = new FullbodyRig(box.appendChild(document.createElement('canvas')), true, () =>
      Promise.resolve({ create })
    )
    third.stand(true)
    await flush()
    expect(box).toHaveAttribute('data-floor', 'hole')
    engine.onView!('stand')
    expect(box.firstElementChild).toHaveAttribute('data-view', 'stand')
    engine.onLift!(-300)
    expect(box).toHaveAttribute('data-floor', 'hole')
    engine.onLift!(160)
    expect(box).toHaveAttribute('data-floor', 'shadow')
    expect(Number(box.style.getPropertyValue('--lift'))).toBeCloseTo(1)
    engine.onLift!(0)
    expect(Number(box.style.getPropertyValue('--lift'))).toBe(0)
  })

  it('読み終わる前に片付けたら、仕組みを作らない（同じ canvas に 2 つ作ると、片方の片付けで絵が消える）', async () => {
    rig().destroy()
    await flush()
    expect(create).not.toHaveBeenCalled()
  })

  it('絵を読んでいる間に片付けたら、できた仕組みもすぐに片付ける', async () => {
    let finish: (made: Engine) => void = () => {}
    create.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)))
    const third = rig()
    await flush()
    third.destroy()
    finish(engine)
    await flush()
    expect(calls).toEqual([['destroy']])
  })

  it('絵が読めなくても、せりふは止めない', async () => {
    const third = rig(true, () => Promise.reject(new Error('読めない')))
    await flush()
    expect(() => {
      third.act('joy')
      third.speak('はい。')
      third.destroy()
    }).not.toThrow()
  })
})

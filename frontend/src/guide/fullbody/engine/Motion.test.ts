import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Camera } from './Camera'
import { FIGURE } from './figure'
import { RAD, transform } from './geometry'
import { Motion } from './Motion'
import { Skeleton } from './Skeleton'

const VIEWS = { bust: [500, 80, 520, 520], stand: [300, 0, 900, 1536] } as const
const STEP = 1 / 60

describe('全身の動き', () => {
  let motion: Motion
  let skeleton: Skeleton
  let camera: Camera
  const cut = vi.fn()

  beforeEach(() => {
    cut.mockClear()
    skeleton = new Skeleton(FIGURE)
    camera = new Camera(document.createElement('canvas'), VIEWS)
    motion = new Motion(FIGURE, skeleton, camera, cut)
  })

  /** 進めて、コマごとの値を集める */
  const run = <T>(seconds: number, read: () => T): T[] =>
    Array.from({ length: Math.round(seconds / STEP) }, () => {
      motion.step(STEP)
      return read()
    })
  const width = (values: number[]) => Math.max(...values) - Math.min(...values)

  it('身ぶりの途中で次の身ぶりに替えても、手を振り続けない', () => {
    motion.act('wave')
    const waving = run(1, () => motion.channels.armRU!)
    expect(Math.max(...waving)).toBeGreaterThan(45 * RAD)
    motion.act('nod')
    run(1.5, () => null)
    const after = run(1, () => [motion.channels.armRU!, motion.channels.handR!])
    expect(Math.max(...after.map(([arm]) => arm))).toBeLessThan(10 * RAD)
    expect(width(after.map(([, hand]) => hand))).toBeLessThan(2 * RAD)
  })

  it('替えた瞬間に、腕が飛ばない', () => {
    motion.act('wave')
    run(1, () => null)
    const before = motion.channels.armRU!
    motion.act('nod')
    motion.step(STEP)
    expect(Math.abs(motion.channels.armRU! - before)).toBeLessThan(6 * RAD)
  })

  it('腕を上げたら手を開き、下ろしたら体の側へ向ける', () => {
    motion.step(STEP)
    expect(motion.open).toEqual({ L: false, R: false })
    motion.act('wave')
    run(1, () => null)
    expect(motion.open).toEqual({ L: false, R: true })
    run(3, () => null)
    expect(motion.open).toEqual({ L: false, R: false })
  })

  it('せりから跳んで、床に着いてから、出終えたと知らせる', () => {
    const done = vi.fn()
    motion.enter('stand', true, done)
    expect(cut).toHaveBeenCalledExactlyOnceWith('stand')
    motion.step(STEP)
    expect(motion.ride).toBeLessThan(-1000)
    const heights = run(1, () => motion.hop + motion.ride)
    expect(Math.max(...heights)).toBeGreaterThan(100)
    expect(done).not.toHaveBeenCalled()
    run(1, () => null)
    expect(done).toHaveBeenCalledOnce()
    expect(motion.hop + motion.ride).toBe(0)
  })

  it('沈んでから、床の下で画角を替えて出てくる', () => {
    const done = vi.fn()
    motion.enter('stand', false, done)
    expect(cut).not.toHaveBeenCalled()
    run(0.3, () => null)
    expect(cut).toHaveBeenCalledExactlyOnceWith('stand')
  })

  it('沈んだまま、出てこない', () => {
    motion.enter(null, false, () => {})
    run(2, () => null)
    expect(motion.ride).toBeLessThan(-300)
  })

  it('跳ねる高さは、画面の更新の速さで変わらない', () => {
    const [slow, fast] = [30, 120].map((fps) => {
      const hopping = new Motion(FIGURE, skeleton, camera, cut)
      hopping.act('joy')
      let top = 0
      for (let i = 0; i < fps; i++) {
        hopping.step(1 / fps)
        top = Math.max(top, hopping.hop)
      }
      return top
    })
    expect(Math.abs(slow - fast) / fast).toBeLessThan(0.06)
  })

  it('笑顔は、身ぶりが終わると、ふつうの顔に戻る', () => {
    motion.act('joy')
    run(1, () => null)
    expect(motion.smile.level).toBeGreaterThan(0.9)
    run(6, () => null)
    expect(motion.smile.level).toBeLessThan(0.05)
  })

  it('話し終えたら、口を閉じる', () => {
    motion.lips.speak('あいうえお', 1)
    const open = run(0.3, () => Math.max(...Object.values(motion.lips.levels)))
    expect(Math.max(...open)).toBeGreaterThan(0.6)
    motion.lips.hush()
    run(0.5, () => null)
    expect(Math.max(...Object.values(motion.lips.levels))).toBeLessThan(0.02)
  })

  it('体が揺れても、立っている足は動かない', () => {
    const ankle = FIGURE.bones.find(({ id }) => id === 'footL')!.a
    const places = run(6, () => {
      skeleton.solve(motion.channels)
      return transform(skeleton.matrixOf('footL'), ankle)
    })
    expect(width(places.map(([x]) => x))).toBeLessThan(0.5)
    expect(width(places.map(([, y]) => y))).toBeLessThan(0.5)
  })
})

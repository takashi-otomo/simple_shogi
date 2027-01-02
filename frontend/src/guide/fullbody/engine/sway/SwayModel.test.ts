import { describe, expect, it } from 'vitest'
import coefficients from './coefficients.json'
import golden from './golden.json'
import { GRAVITY, SwayModel } from './SwayModel'

const STEP = 1 / 120
const STANDING = [0, -GRAVITY, 0, 0, 0, 0, 0, 0, 0]

/** 正解（golden.json）を作ったときと同じ、周期と位相の違う揺れの入力 */
function shake(t: number): number[] {
  const wave = (hz: number, phase = 0) => Math.sin(2 * Math.PI * hz * t + phase)
  const ramp = Math.min(1, t / 0.3) ** 2
  const drive = [
    3 * wave(1.4),
    9 * wave(2.8, 0.4),
    4 * wave(2.8, 1.1),
    0.8 * wave(2.8),
    2.2 * wave(1.4, 0.7),
    0.7 * wave(1.4, 2),
    14 * wave(2.8, 1.6),
    19 * wave(1.4, 2.2),
    6 * wave(1.4, 3.5)
  ].map((x) => ramp * x)
  drive[1] -= GRAVITY
  return drive
}

const run = (model: SwayModel, input: (t: number) => number[], count: number) =>
  Array.from({ length: count }, (_, i) => model.step(STEP, input(i * STEP)))

describe('胸の揺れ', () => {
  it('元の NatuPy と、0.01 mm まで同じ結果になる', () => {
    const shifts = run(new SwayModel({ adult: true, side: 'L' }), shake, 160)
    golden.forEach((expected, i) => {
      const actual = shifts[i * 40 + 39].map((x) => x * 1000)
      const worst = Math.max(...actual.map((x, k) => Math.abs(x - expected[k])))
      expect(worst).toBeLessThan(0.01)
    })
  })

  it('立って止まっている間は、動かない', () => {
    const shifts = run(new SwayModel({ adult: true, side: 'L' }), () => STANDING, 120)
    expect(Math.max(...shifts.flat().map(Math.abs))).toBeLessThan(1e-6)
  })

  it('左右対称の動きでは、右側は左側の鏡写しになる', () => {
    const upAndDown = (t: number) => shake(t).map((x, i) => ([0, 4, 5, 7, 8].includes(i) ? 0 : x))
    const [left, right] = (['L', 'R'] as const).map((side) =>
      run(new SwayModel({ adult: true, side }), upAndDown, 60).at(-1)!
    )
    left.forEach((x, i) => expect(right[i]).toBeCloseTo(i % 3 === 0 ? -x : x, 12))
  })

  it('強く揺らしても、ずれは止まる所がある', () => {
    const hard = (t: number) => shake(t).map((x) => x * 20)
    const shifts = run(
      new SwayModel({ adult: true, side: 'L', softness: 2, damping: 0.25 }),
      hard,
      600
    )
    expect(Math.max(...shifts.flat().map(Math.abs))).toBeLessThan(
      // 点ごとの上限の 1.5 倍に、遅れて出る分の上限を足したもの
      1.5 * Math.max(...Object.values(coefficients.readout.points).map(({ limit }) => limit)) +
        0.001 * coefficients.history.cap_mm
    )
  })

  it('大人の体でなければ、使わせない', () => {
    expect(() => new SwayModel({ adult: false as true, side: 'L' })).toThrow('大人の体だけ')
  })
})

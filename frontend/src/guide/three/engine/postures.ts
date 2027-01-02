import { REST_ARM, type Arm } from './arms'
import type { Move, Posture, Triple } from './gestures'

const ZERO: Triple = [0, 0, 0]
const STANDING: Posture = {
  hip: ZERO,
  hipTurn: ZERO,
  spine: ZERO,
  head: ZERO,
  foot: ZERO,
  heel: 0,
  open: 6,
  left: REST_ARM,
  right: REST_ARM
}

/** 姿勢を、つなぐ計算がしやすい、数の並びにする */
const armNumbers = ({ upper, fore, twist, curl }: Arm) => [...upper, ...fore, twist, curl]
const numbersOf = (p: Posture): number[] => [
  ...[p.hip, p.hipTurn, p.spine, p.head, p.foot].flat(),
  p.heel,
  p.open,
  ...armNumbers(p.left),
  ...armNumbers(p.right)
]
function postureOf(n: readonly number[]): Posture {
  const three = (i: number): Triple => [n[i], n[i + 1], n[i + 2]]
  const arm = (i: number): Arm => ({
    upper: [n[i], n[i + 1]],
    fore: [n[i + 2], n[i + 3]],
    twist: n[i + 4],
    curl: n[i + 5],
    index: n[i + 5]
  })
  return {
    hip: three(0),
    hipTurn: three(3),
    spine: three(6),
    head: three(9),
    foot: three(12),
    heel: n[15],
    open: n[16],
    left: arm(17),
    right: arm(23)
  }
}

interface Frame {
  readonly at: number
  readonly values: readonly number[]
}

/** 書かれていない値を、前の姿勢で埋める */
function framesOf({ keys }: Move): Frame[] {
  let now = STANDING
  return keys.map(([at, { arms, left, right, ...change }]) => {
    now = {
      ...now,
      ...change,
      left: { ...now.left, ...arms, ...left },
      right: { ...now.right, ...arms, ...right }
    }
    return { at, values: numbersOf(now) }
  })
}

/** 前後の傾きの調和平均。山と谷では 0 にして、行き過ぎないようにする */
const slopeAt = (before: number, after: number) =>
  before * after <= 0 ? 0 : (2 * before * after) / (before + after)
const slope = (a: Frame, b: Frame, i: number) =>
  b.at > a.at ? (b.values[i] - a.values[i]) / (b.at - a.at) : 0

/** 時刻から姿勢を出す。行き過ぎず、速さも途切れない 3 次の曲線でつなぐ */
export class Postures {
  readonly seconds: number
  private readonly frames: readonly Frame[]

  constructor(move: Move) {
    this.frames = framesOf(move)
    this.seconds = this.frames.at(-1)!.at
  }

  at(seconds: number): Posture {
    const { frames } = this
    const time = Math.min(this.seconds, Math.max(0, seconds))
    const last = frames.length - 1
    const found = frames.findIndex(({ at }) => at >= time)
    const i = Math.max(0, found - 1)
    const [before, from, to, after] = [i - 1, i, i + 1, i + 2].map(
      (k) => frames[Math.min(last, Math.max(0, k))]
    )
    const span = to.at - from.at
    const u = (time - from.at) / span
    const [u2, u3] = [u * u, u * u * u]
    return postureOf(
      from.values.map((value, k) => {
        const middle = slope(from, to, k)
        const start = slopeAt(slope(before, from, k), middle)
        const end = slopeAt(middle, slope(to, after, k))
        return (
          (2 * u3 - 3 * u2 + 1) * value +
          (u3 - 2 * u2 + u) * span * start +
          (3 * u2 - 2 * u3) * to.values[k] +
          (u3 - u2) * span * end
        )
      })
    )
  }
}

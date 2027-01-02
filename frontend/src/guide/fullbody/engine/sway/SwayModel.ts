import type { Side } from '../types'
import coefficients from './coefficients.json'

/*
 * 胸のやわらかい部分の揺れ。NatuPy の式を TypeScript に移したもの。
 * https://github.com/mino-minomushi/NatuPy
 * （MIT License, Copyright (c) 2026 るー (@ru__ru__ru__ru)。全文は public/licenses/guide-avatar.txt）
 *
 * 胸郭の動きを入れると、胸の表面 19 点の、立って止まっているときからのずれが返る。単位は m・秒・ラジアン。
 * 座標は胸郭に固定で、x は体の左、y は上、z は前。係数は片側 635.07 mL・ビキニの条件で、5 桁に丸めてある
 */
const C = coefficients

export const GRAVITY = 9.80665
/** 表面の 19 点の名前。結果もこの順に並ぶ */
export const SWAY_POINTS = [
  ...['T1', 'T2', 'U1', 'U2', 'U3', 'U4', 'U5', 'M1', 'M2', 'M3', 'M4', 'M5'],
  ...['N1', 'N2', 'N3', 'N4', 'N5', 'B2', 'B3']
] as (keyof typeof C.readout.points)[]
/** 立っているときの、点の位置（体の左側） */
export const restOf = (point: (typeof SWAY_POINTS)[number]) => C.readout.points[point].rest

const MAX_STEP = 0.002
const AXES = [0, 1, 2]
const MODES = [0, 1, 2, 3, 4]

const sum = (list: readonly number[], of: (i: number) => number) =>
  list.reduce((total, i) => total + of(i), 0)
function dot(a: readonly number[], b: readonly number[]): number {
  let total = 0
  for (let i = 0; i < a.length; i++) total += a[i] * b[i]
  return total
}
const cross = (a: readonly number[], b: readonly number[]) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
]
/** なめらかな頭打ち。小さい値はそのまま、大きい値は ±limit に近づく */
const saturate = (x: number, limit = 1) => x / Math.sqrt(1 + (x / limit) ** 2)
/** 角の幅が w の、なめらかな max(x, 0) と、その傾き */
const hinge = (x: number, w: number) => 0.5 * (x + Math.sqrt(x * x + w * w))
const hingeSlope = (x: number, w: number) => 0.5 * (1 + x / Math.sqrt(x * x + w * w))

/** 一次遅れ。入力が dt の間に from から to へまっすぐ変わるときの、正確な値 */
function follow(
  now: readonly number[],
  from: readonly number[],
  to: readonly number[],
  dt: number,
  tau: number
) {
  const q = dt / tau
  const e = Math.exp(-q)
  const m = -Math.expm1(-q) / q
  return now.map((value, i) => e * value + (m - e) * from[i] + (1 - m) * to[i])
}

/** 連立一次方程式を、掃き出し法で解く。m は正定値。引数を書き換える */
function solve(m: number[][], y: number[]): number[] {
  const n = y.length
  for (let k = 0; k < n; k++)
    for (let j = k + 1; j < n; j++) {
      const q = m[j][k] / m[k][k]
      for (let i = k; i < n; i++) m[j][i] -= q * m[k][i]
      y[j] -= q * y[k]
    }
  const x = new Array<number>(n).fill(0)
  for (let k = n - 1; k >= 0; k--) {
    let rest = 0
    for (let j = k + 1; j < n; j++) rest += m[k][j] * x[j]
    x[k] = (y[k] - rest) / m[k][k]
  }
  return x
}

interface Strap {
  direction: number[]
  slack: number
  damping: number
  preload: number
}

/** つながった 5 つの振動と、片側にだけ引く 12 本のひも（皮膚や布が張ること） */
class Dynamics {
  z = [0, 0, 0, 0, 0]
  v = [0, 0, 0, 0, 0]
  private readonly stiffness: number[][]
  private readonly damping: number[][]
  private readonly straps: Strap[]

  constructor(softness: number, damping: number) {
    const c = C.dynamics
    this.stiffness = c.stiffness.map((row) => row.map((x) => x / softness))
    this.damping = c.damping.map((row) => row.map((x) => x * damping))
    this.straps = c.straps.map((strap) => ({
      direction: strap.direction.map((x) => x / Math.sqrt(softness)),
      slack: strap.slack,
      damping: strap.damping * damping,
      preload: hinge(-strap.slack, c.corner)
    }))
  }

  step(dt: number, from: readonly number[], to: readonly number[]) {
    const count = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-9))
    for (let i = 0; i < count; i++) {
      const q = (i + 0.5) / count
      this.substep(
        dt / count,
        from.map((value, k) => value + (to[k] - value) * q)
      )
    }
  }

  private substep(h: number, drive: readonly number[]) {
    const c = C.dynamics
    const { z, v } = this
    const spin = drive.slice(3, 6)
    const spinUp = drive.slice(6, 9)
    // 動いている組織の中心にかかる力（質量あたり）。立って止まっていれば 0
    const at = AXES.map((i) => c.center[i] + sum(MODES, (k) => c.force[k][i] * z[k]))
    const velocity = AXES.map((i) => sum(MODES, (k) => c.force[k][i] * v[k]))
    const euler = cross(spinUp, at)
    const centrifugal = cross(spin, cross(spin, at))
    const coriolis = cross(spin, velocity)
    const force = AXES.map((i) => drive[i] - euler[i] - centrifugal[i] - 2 * coriolis[i])
    force[1] += GRAVITY
    const [wx, wy, wz] = spin
    const squares = [wx * wx, wy * wy, wz * wz, wx * wy, wy * wz, wx * wz]
    const g = MODES.map(
      (k) =>
        dot(c.spin_squared[k], squares) +
        sum(AXES, (i) => c.force[k][i] * force[i] + c.spin[k][i] * spinUp[i]) -
        dot(this.stiffness[k], z)
    )
    const m = MODES.map((k) => MODES.map((j) => (k === j ? 1 : 0) + h * this.damping[k][j]))
    for (const { direction, slack, damping, preload } of this.straps) {
      const stretch = dot(direction, z) - slack
      const tension = hinge(stretch, c.corner) - preload
      const drag = h * damping * hingeSlope(stretch, c.corner)
      for (const k of MODES) {
        g[k] -= direction[k] * tension
        for (const j of MODES) m[k][j] += drag * direction[k] * direction[j]
      }
    }
    const size = Math.sqrt(dot(z, z))
    if (size > c.stop.radius)
      for (const k of MODES) g[k] -= ((c.stop.stiffness * (size - c.stop.radius)) / size) * z[k]
    this.v = solve(
      m,
      MODES.map((k) => v[k] + h * g[k])
    )
    this.z = MODES.map((k) => z[k] + h * this.v[k])
  }
}

/** 入力の組み合わせ 49 個。腕の振りは使わないので、その項は 0 のままにする */
function featuresOf(drive: readonly number[]): number[] {
  const [a, b, c] = [drive[0] / 5, (drive[1] + GRAVITY) / 5, drive[2] / 5].map((x) => saturate(x))
  const [u, v, w] = drive.slice(3, 6).map((x) => saturate(x / 2.5))
  const [x, y, z] = drive.slice(6, 9).map((t) => saturate(t / 25))
  return [
    ...[a, b, c, 0, 0, 0, b * Math.abs(b), a * a, c * c, 0, u, v, w, x, y, z],
    ...[v * v, v * w, u * v, u * u, w * w, y * y, y * v, 0, 0, 0, 0],
    ...[v * a, v * b, v * c, y * a, y * b, y * c, Math.abs(v) * v, Math.abs(y) * y],
    ...[y * z, v * z, y * w, x * v, v * v * v, v * v * y, y * y * v],
    ...[b * b, b * c, a * c, a * b, 0, 0, 0]
  ]
}

/** 入力の組み合わせを、3 つの一次遅れと、3 段の一次遅れに通す */
class History {
  private last: number[] | null = null
  private single: number[][] = []
  private triple: number[][] = []

  step(dt: number, drive: readonly number[]): number[] {
    const now = featuresOf(drive)
    if (this.last) {
      const last = this.last
      this.single = this.single.map((s, i) => follow(s, last, now, dt, [0.018, 0.075, 0.24][i]))
      let [from, to] = [last, now]
      this.triple = this.triple.map((stage) => {
        const next = follow(stage, from, to, dt, 0.03)
        ;[from, to] = [stage, next]
        return next
      })
    } else {
      this.single = [now, now, now]
      this.triple = [now, now, now]
    }
    this.last = now
    return [...this.single.flat(), ...this.triple[2]]
  }
}

interface SwayOptions {
  /** 大人の体だけが対象（NatuPy の決まり） */
  adult: true
  side: Side
  /** 柔らかさ。標準は 1、2 まで */
  softness?: number
  /** 揺れの止まりやすさ。標準は 1、0.25 まで */
  damping?: number
}

export class SwayModel {
  private readonly dynamics: Dynamics
  private readonly history = new History()
  private readonly sign: 1 | -1
  private force = [0, 0, 0]
  private last: number[] | null = null

  constructor({ adult, side, softness = 1, damping = 1 }: SwayOptions) {
    if (!adult) throw new Error('胸の揺れは、大人の体だけが対象')
    this.sign = side === 'L' ? 1 : -1
    this.dynamics = new Dynamics(softness, damping)
  }

  /**
   * dt 秒進めて、19 点のずれ（m）を [x, y, z, x, y, z, …] で返す。1 回目は、始まりの入力を覚えるだけ。
   * drive は 9 個の数: 重力 − 加速度（m/s²）、回る速さ（rad/s）、回る速さの変化（rad/s²）
   */
  step(dt: number, input: readonly number[]): number[] {
    // 右側は、左側の鏡写し
    const drive = input.map((x, i) => ([0, 4, 5, 7, 8].includes(i) ? this.sign * x : x))
    if (this.last) {
      this.dynamics.step(dt, this.last, drive)
      this.force = follow(this.force, forceAtRest(this.last), forceAtRest(drive), dt, 0.015)
    }
    this.last = drive
    const history = this.history.step(dt, drive)
    const { cap_mm: cap, weights } = C.history
    return this.read().map((value, i) => {
      const late = Math.max(-cap, Math.min(cap, dot(weights[i], history)))
      return (value + 0.001 * late) * (i % 3 === 0 ? this.sign : 1)
    })
  }

  /** 5 つの振動を、19 点のずれに直す */
  private read(): number[] {
    const { z, v } = this.dynamics
    const bent = z.map((x) => saturate(x, C.readout.bend_limit))
    const features = [...z, 0]
    for (const i of MODES) for (const j of MODES.slice(i)) features.push(bent[i] * bent[j])
    features.push(
      0,
      0,
      ...v.map((x) => saturate(x, 0.9)),
      ...this.force.map((x) => saturate(x, 23))
    )
    return SWAY_POINTS.flatMap((name) => {
      const { weights, limit } = C.readout.points[name]
      const shift = weights.map((row) => dot(features, row))
      const size = Math.sqrt(dot(shift, shift))
      if (size <= limit) return shift
      // なめらかな安全弁。上限の 1.5 倍を超えない
      const capped = limit + 0.5 * limit * (1 - Math.exp(-(size - limit) / (0.5 * limit)))
      return shift.map((x) => (x * capped) / size)
    })
  }
}

function forceAtRest(drive: readonly number[]): number[] {
  const { center } = C.dynamics
  const spin = drive.slice(3, 6)
  const euler = cross(drive.slice(6, 9), center)
  const centrifugal = cross(spin, cross(spin, center))
  return AXES.map((i) => drive[i] - euler[i] - centrifugal[i] + (i === 1 ? GRAVITY : 0))
}

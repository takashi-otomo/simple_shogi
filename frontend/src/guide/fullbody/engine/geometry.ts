import { clamp } from '../../helper/motion'
import type { Point } from './types'

export const RAD = Math.PI / 180

/** 2 次元の変換 [a, b, c, d, e, f]: x' = a x + c y + e、y' = b x + d y + f */
export type Affine = readonly [number, number, number, number, number, number]

/** B を掛けてから、A を掛ける */
export const multiply = (A: Affine, B: Affine): Affine => [
  A[0] * B[0] + A[2] * B[1],
  A[1] * B[0] + A[3] * B[1],
  A[0] * B[2] + A[2] * B[3],
  A[1] * B[2] + A[3] * B[3],
  A[0] * B[4] + A[2] * B[5] + A[4],
  A[1] * B[4] + A[3] * B[5] + A[5]
]

export const transform = (M: Affine, [x, y]: Point): Point => [
  M[0] * x + M[2] * y + M[4],
  M[1] * x + M[3] * y + M[5]
]

export const translate = (x: number, y: number): Affine => [1, 0, 0, 1, x, y]

/** 点を軸に回す */
export function rotateAround([x, y]: Point, angle: number): Affine {
  const s = Math.sin(angle)
  const c = Math.cos(angle)
  return [c, s, -s, c, x - c * x + s * y, y - s * x - c * y]
}

/** a から b まで、0 から 1 へなめらかに変わる */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}

/** 四角の中なら 1。左右と上は feather の幅でぼかし、下は外へだけぼかす */
export const insideBox = (
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  [x, y]: Point,
  feather: number
) =>
  smoothstep(x0 - feather, x0 + feather, x) *
  (1 - smoothstep(x1 - feather, x1 + feather, x)) *
  smoothstep(y0 - feather, y0 + feather, y) *
  (1 - smoothstep(y1, y1 + feather, y))

/** 点から線分までの距離と、いちばん近い所の割合（0〜1） */
export function toSegment([px, py]: Point, [ax, ay]: Point, [bx, by]: Point): [number, number] {
  const vx = bx - ax
  const vy = by - ay
  const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1), 0, 1)
  return [Math.hypot(px - ax - vx * t, py - ay - vy * t), t]
}

export function toPolyline(p: Point, line: readonly Point[]): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) best = Math.min(best, toSegment(p, line[i - 1], line[i])[0])
  return best
}

import type { Side, SwayFigure } from '../types'
import { restOf, SWAY_POINTS } from './SwayModel'

/** 片側の、揺れる頂点と、19 点それぞれに付いていく割合 */
export interface SwayPatch {
  readonly side: Side
  readonly vertices: Uint32Array
  readonly shares: Float32Array
}

/** 点の影響が広がる幅と、届く距離（m） */
const SPREAD = 0.022
const REACH = 0.05

/** 頂点ごとに、表面の 19 点のどれに付いていくかを決める。絵には奥行きがないので、正面から見た距離で測る */
export function attachSway(
  { tips, scale }: SwayFigure,
  rest: Float32Array,
  candidates: readonly number[],
  shareOf: (vertex: number) => number
): SwayPatch[] {
  const points = SWAY_POINTS.map(restOf)
  const front = restOf('N3')
  return (['L', 'R'] as const).map((side) => {
    const sign = side === 'L' ? 1 : -1
    const vertices: number[] = []
    const shares: number[] = []
    for (const v of candidates) {
      const body = shareOf(v)
      // 絵の座標から、胸郭の座標へ。右側は、左側の鏡写しで測る
      const x = (sign * (rest[v * 2] - tips[side][0])) / scale + front[0]
      const y = -(rest[v * 2 + 1] - tips[side][1]) / scale + front[1]
      const distances = points.map((p) => Math.hypot(x - p[0], y - p[1]))
      const q = Math.max(0, 1 - Math.min(...distances) / REACH)
      const fade = q * q * (3 - 2 * q) * body
      if (body < 0.01 || fade < 1e-3) continue
      const near = distances.map((r) => Math.exp(-0.5 * (r / SPREAD) ** 2))
      const total = near.reduce((a, b) => a + b, 0) || 1
      vertices.push(v)
      for (const r of near) shares.push((fade * r) / total)
    }
    return { side, vertices: new Uint32Array(vertices), shares: new Float32Array(shares) }
  })
}

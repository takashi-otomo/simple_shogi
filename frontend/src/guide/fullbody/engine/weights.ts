import { smoothstep, toPolyline } from './geometry'
import type { Grid } from './Grid'
import type { Figure, Part, Point } from './types'

/** 1 つの頂点が付いていく骨の数の上限 */
export const SLOTS = 4

/** 頂点ごとに、どの骨（番号）に、どれだけ付いていくか */
export interface Weights {
  readonly bones: Uint8Array
  readonly shares: Float32Array
  /** 決まった頂点 */
  readonly known: Uint8Array
}

const emptyWeights = (size: number): Weights => ({
  bones: new Uint8Array(size * SLOTS),
  shares: new Float32Array(size * SLOTS),
  known: new Uint8Array(size)
})

function copy(from: Weights, source: number, to: Weights, target: number) {
  for (let k = 0; k < SLOTS; k++) {
    to.bones[target * SLOTS + k] = from.bones[source * SLOTS + k]
    to.shares[target * SLOTS + k] = from.shares[source * SLOTS + k]
  }
  to.known[target] = 1
}

/** 大きい順に 4 つまで入れ、合計を 1 にする */
function assign({ bones, shares, known }: Weights, node: number, list: [number, number][]) {
  const top = list.sort((p, q) => q[1] - p[1]).slice(0, SLOTS)
  const sum = top.reduce((total, [, share]) => total + share, 0) || 1
  for (let k = 0; k < SLOTS; k++) {
    bones[node * SLOTS + k] = top[k]?.[0] ?? 0
    shares[node * SLOTS + k] = (top[k]?.[1] ?? 0) / sum
  }
  known[node] = 1
}

/** パーツの網の重み。host は、付いていく先（follow・joint）のパーツの重み */
export function weightsFor(figure: Figure, part: Part, grid: Grid, host: Weights | null): Weights {
  const around = host && spreadOut(host, grid)
  if (around && !part.joint) {
    const weights = emptyWeights(grid.size)
    grid.used.forEach((used, node) => used && copy(around, node, weights, node))
    return weights
  }
  const weights = boneWeights(figure, part, grid)
  fillEdges(weights, grid)
  if (around && part.joint) blendJoint(weights, around, grid, part.joint.y)
  return weights
}

/** 近い骨ほど大きくし、境目は blend の幅でなめらかにつなぐ */
function boneWeights(figure: Figure, part: Part, grid: Grid): Weights {
  const weights = emptyWeights(grid.size)
  const reaches = figure.bones.flatMap((bone, index) => {
    if (!part.bones.includes(bone.id)) return []
    const line = bone.seed ?? [bone.a, bone.b]
    return [{ index, blend: bone.blend ?? figure.blend, distances: reach(grid, line, bone.r) }]
  })
  for (const node of grid.solidNodes) {
    const list = reaches
      .filter(({ distances }) => distances[node] < Infinity)
      .map(({ index, blend, distances }): [number, number] => [
        index,
        Math.exp(-distances[node] / blend)
      ])
      .sort((p, q) => q[1] - p[1])
    // ごく小さい重みは捨てる。遠い骨に、わずかに引かれ続けるのを止める
    const kept = list.filter(([, share], k) => k < SLOTS && share >= list[0][1] * 0.03)
    if (kept.length > 0 && kept[0][1] > 0) assign(weights, node, kept)
  }
  return weights
}

/** 骨の線のそばから、太さ r の中を絵づたいに広げた所を 0 とした距離 */
function reach(grid: Grid, line: readonly Point[], r: number): Float64Array {
  const near = (node: number) => toPolyline(grid.at(node), line)
  let start = grid.solidNodes.filter((node) => near(node) <= grid.cell)
  if (start.length === 0) {
    const nearest = grid.solidNodes.reduce(
      (best, node) => (near(node) < best.distance ? { node, distance: near(node) } : best),
      { node: -1, distance: grid.cell * 3 }
    )
    start = nearest.node < 0 ? [] : [nearest.node]
  }
  const seen = new Set(start)
  for (const stack = [...start]; stack.length > 0;) {
    for (const q of grid.cellsAround(stack.pop()!)) {
      if (!grid.solid[q]) continue
      for (const corner of grid.corners(q))
        if (!seen.has(corner) && near(corner) <= r) {
          seen.add(corner)
          stack.push(corner)
        }
    }
  }
  return grid.distancesFrom(seen)
}

/** 決まっていない頂点に、となりの重みを順に写す */
function flood(weights: Weights, start: number[], next: (node: number) => number[]) {
  for (let queue = start; queue.length > 0;) {
    const reached: number[] = []
    for (const node of queue)
      for (const near of next(node)) {
        if (weights.known[near]) continue
        copy(weights, node, weights, near)
        reached.push(near)
      }
    queue = reached
  }
}

/** ふちの頂点は、となりの中身の頂点と同じ動きにする */
const fillEdges = (weights: Weights, grid: Grid) =>
  flood(
    weights,
    grid.solidNodes.filter((node) => weights.known[node]),
    (node) =>
      grid
        .cellsAround(node)
        .filter((q) => grid.filled[q])
        .flatMap((q) => [...grid.corners(q)])
  )

/** 付く先の絵の外には、いちばん近い所の重みを使う */
function spreadOut(host: Weights, grid: Grid): Weights {
  const weights = {
    bones: host.bones.slice(),
    shares: host.shares.slice(),
    known: host.known.slice()
  }
  const start = [...weights.known.keys()].filter((node) => weights.known[node])
  flood(weights, start, (node) => grid.neighbors(node))
  return weights
}

/** 上の端は付く先と同じ重みにし、下へ行くほど自分の重みに替える。切り口で段にならない */
function blendJoint(weights: Weights, host: Weights, grid: Grid, [top, bottom]: Point) {
  grid.used.forEach((used, node) => {
    const fromHost = 1 - smoothstep(top, bottom, grid.at(node)[1])
    if (!used || fromHost <= 0) return
    const own = weights.known[node] ? 1 - fromHost : 0
    const mixed = new Map<number, number>()
    for (const [from, ratio] of [
      [weights, own],
      [host, 1 - own]
    ] as const)
      for (let k = node * SLOTS; k < (node + 1) * SLOTS; k++) {
        const share = from.shares[k] * ratio
        if (share > 0) mixed.set(from.bones[k], (mixed.get(from.bones[k]) ?? 0) + share)
      }
    assign(weights, node, [...mixed])
  })
}

import { clamp } from '../../helper/motion'
import { insideBox, smoothstep, toSegment } from './geometry'
import { Grid, nodesOf, type Silhouette } from './Grid'
import { attachSway, type SwayPatch } from './sway/attach'
import type { Figure, Part, Point, Soft } from './types'
import { SLOTS, weightsFor, type Weights } from './weights'

/** 1 枚のテクスチャに詰めたパーツ。shift は、元の絵の位置からのずれ */
export interface Layer extends Silhouette {
  readonly part: Part
  readonly shift: Point
}

/** 全部のパーツをまとめた網。配列は、頂点ごとに並ぶ */
export interface Mesh {
  readonly count: number
  readonly rest: Float32Array
  readonly shift: Float32Array
  /** 顔を描いたパーツか */
  readonly onFace: Uint8Array
  readonly bones: Uint8Array
  readonly shares: Float32Array
  /** 頭と、胸から先（頭・腕）に付いている割合 */
  readonly head: Float32Array
  readonly limbs: Float32Array
  readonly triangles: Uint16Array
  /** 揺れる所ごとの、頂点・重み・付け根からの割合の並び */
  readonly soft: readonly Float32Array[]
  /** 手の向きで描き分ける頂点 */
  readonly swaps: readonly { vertex: number; show: 'open' | 'rest'; side: 'L' | 'R' }[]
  readonly sway: readonly SwayPatch[]
}

interface Piece {
  readonly layer: Layer
  readonly grid: Grid
  readonly weights: Weights
  readonly nodes: readonly number[]
  /** この網の、最初の頂点の番号 */
  readonly from: number
}

const hostOf = (part: Part) => part.follow ?? part.joint?.part

export function buildMesh(figure: Figure, layers: readonly Layer[]): Mesh {
  const grids = layers.map((layer) => new Grid(figure.size, figure.cell, layer))
  const weigh = (i: number, host: Weights | null) =>
    weightsFor(figure, layers[i].part, grids[i], host)
  // 付いていくパーツは、付く先の重みを使う
  const own = layers.map(({ part }, i) => (hostOf(part) ? null : weigh(i, null)))
  let count = 0
  const pieces = layers.map((layer, i): Piece => {
    const host = layers.findIndex(({ part }) => part.id === hostOf(layer.part))
    const nodes = nodesOf(grids[i].used)
    const from = count
    count += nodes.length
    return { layer, grid: grids[i], weights: own[i] ?? weigh(i, own[host]), nodes, from }
  })

  const rest = new Float32Array(count * 2)
  const shift = new Float32Array(count * 2)
  const onFace = new Uint8Array(count)
  const bones = new Uint8Array(count * SLOTS)
  const shares = new Float32Array(count * SLOTS)
  for (const { layer, grid, weights, nodes, from } of pieces)
    nodes.forEach((node, i) => {
      const v = from + i
      if (!weights.known[node]) weights.shares[node * SLOTS] = 1
      rest.set(grid.at(node), v * 2)
      shift.set(layer.shift, v * 2)
      onFace[v] = layer.part.id === figure.face.part ? 1 : 0
      bones.set(weights.bones.subarray(node * SLOTS, (node + 1) * SLOTS), v * SLOTS)
      shares.set(weights.shares.subarray(node * SLOTS, (node + 1) * SLOTS), v * SLOTS)
    })

  const shareOf = (names: readonly string[]) => {
    const on = figure.bones.map(({ id }) => names.includes(id))
    return (v: number) => {
      let sum = 0
      for (let k = v * SLOTS; k < (v + 1) * SLOTS; k++) if (on[bones[k]]) sum += shares[k]
      return sum
    }
  }
  const all = (share: (v: number) => number) =>
    Float32Array.from({ length: count }, (_, v) => share(v))
  const swayPiece = pieces.find(({ layer }) => layer.part.id === figure.sway.part)
  return {
    count,
    rest,
    shift,
    onFace,
    bones,
    shares,
    head: all(shareOf(['head', ...bonesUnder(figure, 'head')])),
    limbs: all(shareOf(bonesUnder(figure, 'chest'))),
    triangles: triangulate(pieces, bones, shares),
    soft: figure.soft.map((soft) => softVertices(soft, pieces, rest, shareOf(soft.on))),
    swaps: pieces.flatMap(({ layer: { part }, nodes, from }) =>
      part.show
        ? nodes.map((_, i) => ({
            vertex: from + i,
            show: part.show!,
            side: /R(\.|$)/.test(figure.bones[bones[(from + i) * SLOTS]].id) ? 'R' : 'L'
          }))
        : []
    ),
    sway: swayPiece
      ? attachSway(
          figure.sway,
          rest,
          swayPiece.nodes.map((_, i) => swayPiece.from + i),
          shareOf(figure.sway.on)
        )
      : []
  }
}

/** 骨 top から先の骨（top は含まない） */
export function bonesUnder({ bones }: Figure, top: string): string[] {
  const isUnder = (parent: string | undefined): boolean =>
    parent !== undefined &&
    (parent === top || isUnder(bones.find(({ id }) => id === parent)?.parent))
  return bones.filter(({ parent }) => isUnder(parent)).map(({ id }) => id)
}

/** 奥のパーツから順に、マスを 2 つの三角形にする */
function triangulate(
  pieces: readonly Piece[],
  bones: Uint8Array,
  shares: Float32Array
): Uint16Array {
  /** まったく別の骨に付いている */
  const apart = (u: number, v: number) => {
    let same = 0
    for (let k = u * SLOTS; k < (u + 1) * SLOTS; k++)
      for (let j = v * SLOTS; j < (v + 1) * SLOTS; j++)
        if (bones[k] === bones[j]) same += Math.min(shares[k], shares[j])
    return same < 0.15
  }
  const triangles: number[] = []
  for (const { grid, nodes, from } of [...pieces].sort((p, q) => p.layer.part.z - q.layer.part.z)) {
    const vertexOf = new Map(nodes.map((node, i) => [node, from + i]))
    for (const q of nodesOf(grid.filled)) {
      const [a, b, c, d] = grid.corners(q).map((node) => vertexOf.get(node)!)
      // すき間をまたぐふちのマスは描かない。腕を上げたときに、裾との間で細く引きのばされる
      if (!grid.solid[q] && (apart(a, d) || apart(b, c) || apart(a, b) || apart(c, d))) continue
      triangles.push(a, b, c, b, d, c)
    }
  }
  return new Uint16Array(triangles)
}

/** 揺れる所の頂点を選ぶ。付いていくパーツと、つなぎ目でつながるパーツも、一緒に揺らす */
function softVertices(
  soft: Soft,
  pieces: readonly Piece[],
  rest: Float32Array,
  shareOf: (v: number) => number
): Float32Array {
  const list: number[] = []
  for (const { layer, nodes, from } of pieces) {
    const { id, follow, joint } = layer.part
    if (![id, follow, joint?.part].includes(soft.part)) continue
    for (let v = from; v < from + nodes.length; v++) {
      const [weight, along] = softAt(soft, [rest[v * 2], rest[v * 2 + 1]])
      const share = weight * shareOf(v)
      if (share > 0.01) list.push(v, share, along)
    }
  }
  return new Float32Array(list)
}

/** 揺れる範囲に入る割合と、付け根（0）から先（1）までの位置 */
function softAt(soft: Soft, p: Point): [number, number] {
  if (soft.box) {
    const [, top, , bottom] = soft.box
    return [insideBox(soft.box, p, 12), clamp((p[1] - top) / (bottom - top), 0, 1)]
  }
  let passed = 0
  let best = { distance: Infinity, along: 0 }
  for (let k = 1; k < soft.chain.length; k++) {
    const [from, to] = [soft.chain[k - 1], soft.chain[k]]
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const [distance, t] = toSegment(p, from, to)
    if (distance < best.distance) best = { distance, along: passed + length * t }
    passed += length
  }
  return [1 - smoothstep(soft.r * 0.55, soft.r, best.distance), best.along / passed]
}

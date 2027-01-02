import type { Point, Rect } from './types'

/** パーツの絵の、不透明度と、元の絵の中での範囲 */
export interface Silhouette {
  readonly box: Rect
  readonly alpha: Uint8Array
}

/** マスを不透明とみなす、濃い画素の割合 */
const SOLID_RATIO = 0.3

/** 絵に重ねた方眼。絵のあるマスだけを、網にする */
export class Grid {
  /** 横に並ぶマスと頂点の数 */
  readonly cols: number
  readonly nx: number
  /** 頂点の総数 */
  readonly size: number
  /** 絵が少しでもあるマスと、中身のあるマス */
  readonly filled: Uint8Array
  readonly solid: Uint8Array
  /** 網に使う頂点 */
  readonly used: Uint8Array
  /** 中身のあるマスの角 */
  readonly solidNodes: readonly number[]

  constructor(
    size: number,
    readonly cell: number,
    silhouette: Silhouette
  ) {
    this.cols = Math.ceil(size / cell)
    this.nx = this.cols + 1
    this.size = this.nx * this.nx
    this.filled = new Uint8Array(this.cols ** 2)
    this.solid = new Uint8Array(this.cols ** 2)
    this.used = new Uint8Array(this.size)
    this.measure(silhouette)
    const solidNodes = new Uint8Array(this.size)
    for (let q = 0; q < this.filled.length; q++) {
      if (!this.filled[q]) continue
      for (const n of this.corners(q)) {
        this.used[n] = 1
        if (this.solid[q]) solidNodes[n] = 1
      }
    }
    this.solidNodes = nodesOf(solidNodes)
  }

  private measure({ box: [left, top, width, height], alpha }: Silhouette) {
    const { cell, cols } = this
    const counts = new Uint16Array(this.filled.length)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const a = alpha[y * width + x]
        if (a <= 8) continue
        const q = Math.floor((y + top) / cell) * cols + Math.floor((x + left) / cell)
        this.filled[q] = 1
        if (a > 128) counts[q]++
      }
    counts.forEach((count, q) => (this.solid[q] = count >= cell * cell * SOLID_RATIO ? 1 : 0))
  }

  at = (node: number): Point => [
    (node % this.nx) * this.cell,
    Math.floor(node / this.nx) * this.cell
  ]

  /** マスの 4 つの角（左上・右上・左下・右下） */
  corners(q: number): readonly [number, number, number, number] {
    const first = Math.floor(q / this.cols) * this.nx + (q % this.cols)
    return [first, first + 1, first + this.nx, first + this.nx + 1]
  }

  /** 頂点のまわりのマス */
  cellsAround(node: number): number[] {
    const i = node % this.nx
    const j = Math.floor(node / this.nx)
    const cells: number[] = []
    for (const b of [j - 1, j])
      for (const a of [i - 1, i])
        if (a >= 0 && b >= 0 && a < this.cols && b < this.cols) cells.push(b * this.cols + a)
    return cells
  }

  /** 上下左右のとなりの頂点 */
  neighbors(node: number): number[] {
    const i = node % this.nx
    const out: number[] = []
    if (i + 1 < this.nx) out.push(node + 1)
    if (i > 0) out.push(node - 1)
    if (node + this.nx < this.size) out.push(node + this.nx)
    if (node >= this.nx) out.push(node - this.nx)
    return out
  }

  /** seeds からの、絵の中を通った距離。腕と胴のすき間を飛び越えない */
  distancesFrom(seeds: Iterable<number>): Float64Array {
    const distances = new Float64Array(this.size).fill(Infinity)
    const queue = new NearestFirst()
    const visit = (node: number, distance: number) => {
      distances[node] = distance
      queue.push(distance, node)
    }
    for (const node of seeds) visit(node, 0)
    for (let next = queue.pop(); next; next = queue.pop()) {
      const [distance, node] = next
      if (distance > distances[node]) continue
      for (const q of this.cellsAround(node)) {
        if (!this.solid[q]) continue
        for (const corner of this.corners(q)) {
          const step = Math.abs(corner - node)
          const straight = step === 1 || step === this.nx
          const reached = distance + this.cell * (straight ? 1 : 1.4142)
          if (reached < distances[corner]) visit(corner, reached)
        }
      }
    }
    return distances
  }
}

export const nodesOf = (flags: Uint8Array): number[] =>
  [...flags.keys()].filter((node) => flags[node] === 1)

/** 近い順に取り出す（二分ヒープ） */
class NearestFirst {
  private readonly heap: [distance: number, node: number][] = []

  push(distance: number, node: number) {
    const { heap } = this
    let i = heap.push([distance, node]) - 1
    while (i > 0) {
      const up = (i - 1) >> 1
      if (heap[up][0] <= heap[i][0]) break
      ;[heap[up], heap[i]] = [heap[i], heap[up]]
      i = up
    }
  }

  pop(): [number, number] | undefined {
    const { heap } = this
    const top = heap[0]
    const last = heap.pop()
    if (heap.length === 0 || !last) return top
    heap[0] = last
    for (let i = 0; ;) {
      let least = i
      for (const child of [2 * i + 1, 2 * i + 2])
        if (child < heap.length && heap[child][0] < heap[least][0]) least = child
      if (least === i) return top
      ;[heap[least], heap[i]] = [heap[i], heap[least]]
      i = least
    }
  }
}

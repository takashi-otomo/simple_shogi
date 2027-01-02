import { describe, expect, it } from 'vitest'
import { FIGURE } from './figure'
import { buildMesh, type Layer, type Mesh } from './mesh'
import type { Bone, Figure, Part, Rect } from './types'
import { SLOTS } from './weights'

/** 胴と、すき間をあけて下げた腕。腕は、上腕と前腕に分かれる */
const BONES: Bone[] = [
  { id: 'body', a: [60, 180], b: [60, 20], r: 60 },
  { id: 'upper', parent: 'body', a: [130, 20], b: [130, 100], r: 30 },
  { id: 'fore', parent: 'upper', a: [130, 100], b: [130, 180], r: 30 }
]
const part = (id: string, z: number, more: Partial<Part>): Part => ({
  id,
  img: id,
  bones: [],
  z,
  ...more
})
const layer = (of: Part, box: Rect): Layer => ({
  part: of,
  box,
  alpha: new Uint8Array(box[2] * box[3]).fill(255),
  shift: [0, 0]
})
const build = (layers: Layer[], more: Partial<Figure> = {}) =>
  buildMesh(
    {
      ...FIGURE,
      size: 200,
      cell: 10,
      blend: 12,
      bones: BONES,
      parts: layers.map((l) => l.part),
      soft: [],
      ...more
    },
    layers
  )

/** パーツの並び順に積んだ網の、位置が合う頂点の重み */
function weightsAt(mesh: Mesh, x: number, y: number) {
  const found: Record<string, number>[] = []
  for (let v = 0; v < mesh.count; v++) {
    if (mesh.rest[v * 2] !== x || mesh.rest[v * 2 + 1] !== y) continue
    const weights: Record<string, number> = {}
    for (let k = v * SLOTS; k < (v + 1) * SLOTS; k++)
      if (mesh.shares[k] > 0) weights[BONES[mesh.bones[k]].id] = mesh.shares[k]
    found.push(weights)
  }
  return found
}

const body = layer(part('body', 0, { bones: ['body'] }), [20, 10, 80, 180])
const arm = layer(part('arm', 1, { bones: ['upper', 'fore'] }), [120, 10, 20, 180])

describe('パーツの網', () => {
  it('どの頂点も、付いていく割合の合計が 1 になる', () => {
    const mesh = build([body, arm])
    for (let v = 0; v < mesh.count; v++) {
      const sum = mesh.shares.slice(v * SLOTS, (v + 1) * SLOTS).reduce((a, b) => a + b, 0)
      expect(sum).toBeCloseTo(1, 5)
    }
  })

  it('1 枚の絵でも、すき間の向こうの骨には付かない', () => {
    // 胴と腕が、離れて 1 枚に描いてある
    const box: Rect = [20, 10, 120, 180]
    const both = layer(part('both', 0, { bones: ['body', 'upper'] }), box)
    for (let y = 0; y < box[3]; y++) both.alpha.fill(0, y * box[2] + 80, y * box[2] + 100)
    const mesh = build([both])
    expect(weightsAt(mesh, 90, 60)).toEqual([{ body: 1 }])
    expect(weightsAt(mesh, 130, 60)).toEqual([{ upper: 1 }])
  })

  it('ひじでは、上腕と前腕を混ぜて、なめらかに曲げる', () => {
    const [elbow] = weightsAt(build([arm]), 130, 100)
    expect(elbow.upper).toBeCloseTo(0.5, 1)
    expect(elbow.fore).toBeCloseTo(0.5, 1)
  })

  it('付いていくパーツは、付く先と同じ重みで動く', () => {
    const ribbon = layer(part('ribbon', 2, { follow: 'arm' }), [120, 80, 30, 40])
    const mesh = build([arm, ribbon])
    for (const y of [80, 100, 120]) {
      const [host, own] = weightsAt(mesh, 130, y)
      expect(own).toEqual(host)
    }
  })

  it('つなぎ目の上の端は付く先と同じ、下の端は自分の骨だけで動く', () => {
    const sleeve = layer(
      part('sleeve', 2, { bones: ['fore'], joint: { part: 'arm', y: [60, 140] } }),
      [120, 60, 20, 120]
    )
    const mesh = build([arm, sleeve])
    const [host, top] = weightsAt(mesh, 130, 60)
    expect(top).toEqual(host)
    expect(weightsAt(mesh, 130, 150)[1]).toEqual({ fore: 1 })
  })

  it('奥のパーツから順に描く', () => {
    const mesh = build([arm, body])
    const first = mesh.rest[mesh.triangles[0] * 2]
    const last = mesh.rest[mesh.triangles.at(-1)! * 2]
    expect(first).toBeLessThan(110)
    expect(last).toBeGreaterThan(110)
  })

  it('揺れる所は、付け根から先へ、大きく動くようになる', () => {
    const mesh = build([arm], {
      soft: [
        {
          part: 'arm',
          bone: 'upper',
          anchor: [130, 20],
          chain: [
            [130, 20],
            [130, 180]
          ],
          r: 40,
          on: ['upper', 'fore'],
          k: 60,
          c: 6,
          gain: 1,
          max: 20
        }
      ]
    })
    const [list] = mesh.soft
    const along = (y: number) => {
      for (let k = 0; k < list.length; k += 3)
        if (mesh.rest[list[k] * 2] === 130 && mesh.rest[list[k] * 2 + 1] === y) return list[k + 2]
      throw new Error(`揺れる頂点がない: ${y}`)
    }
    expect(along(20)).toBeCloseTo(0, 5)
    expect(along(100)).toBeCloseTo(0.5, 5)
    expect(along(180)).toBeCloseTo(1, 5)
  })
})

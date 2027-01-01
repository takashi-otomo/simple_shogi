import { lerp } from '../helper/motion'
import type { MouthShape } from '../helper/visemes'

/** 唇の 4 本の線。上唇の上と下、下唇の上と下 */
export const LIP_LINES = ['ot', 'it', 'ib', 'ob'] as const
type LipLine = (typeof LIP_LINES)[number]
type Lines = Record<LipLine, readonly number[]>
export type LipWeights = Record<MouthShape, number>
export const SHAPES: readonly MouthShape[] = ['n', 'a', 'i', 'u', 'e', 'o']

interface Lips extends Lines {
  /** 左右の口角の横の位置 */
  x: readonly [number, number]
  /** 動かすときの幅と、口角の高さ。音どうしで近づけてある */
  w: number
  cy: number
}

/** 口の絵ごとの、唇の線の高さ（左の口角から右の口角までの 9 か所）。もとの絵（1024×1024）の画素 */
export const LIPS: Record<MouthShape, Lips> = {
  n: {
    x: [469, 556],
    w: 87,
    cy: 508,
    ot: [507.5, 508, 505, 502, 503.5, 502, 504, 506.5, 507.5],
    it: [507.5, 511.5, 512.5, 514, 515, 514, 512.5, 511, 507.5],
    ib: [507.5, 511.5, 512.5, 514, 515, 514, 512.5, 511, 507.5],
    ob: [507.5, 519.5, 528, 533, 534, 533, 529, 520, 507.5]
  },
  a: {
    x: [477, 549],
    w: 77,
    cy: 510.5,
    ot: [513, 507, 502.5, 500.5, 502, 500.5, 502.5, 507, 513],
    it: [513, 511, 510, 509.5, 509.5, 509.5, 510, 511, 513],
    ib: [513, 521, 527.5, 530.5, 531, 530.5, 527.5, 521, 513],
    ob: [513, 533, 541, 546, 547, 546, 541, 532, 513]
  },
  i: {
    x: [473, 552],
    w: 84,
    cy: 509.5,
    ot: [512, 506.5, 504, 501.5, 503.5, 501.5, 504, 507, 512],
    it: [512, 513.5, 513, 512.5, 513, 512.5, 513, 513.5, 512],
    ib: [512, 515, 517, 518, 518.5, 518, 517, 515, 512],
    ob: [512, 525, 532, 535, 535.5, 535, 532, 525, 512]
  },
  u: {
    x: [481, 543],
    w: 75,
    cy: 510,
    ot: [511.5, 506, 503.5, 501.5, 504, 501.5, 503.5, 507, 512.5],
    it: [511.5, 512.5, 513, 513.5, 514, 513.5, 513, 512.5, 512.5],
    ib: [511.5, 513.5, 514, 514.5, 515, 514.5, 514, 513.5, 512.5],
    ob: [511.5, 524, 529, 532.5, 533, 532.5, 530, 525, 512.5]
  },
  e: {
    x: [476, 548],
    w: 80,
    cy: 510.5,
    ot: [513.5, 507, 503, 500, 502, 500.5, 503, 508, 513],
    it: [513.5, 512.5, 510.5, 510, 510, 510, 510.5, 512.5, 513],
    ib: [513.5, 519, 523, 525.5, 526.5, 526, 523, 519, 513],
    ob: [513.5, 531, 538, 541.5, 542, 541.5, 538, 531, 513]
  },
  o: {
    x: [486, 538],
    w: 68,
    cy: 511.5,
    ot: [517, 507, 502.5, 501, 503.5, 501, 503, 507.5, 518],
    it: [517, 518, 514.5, 512.5, 513.5, 512.5, 514.5, 518, 518],
    ib: [517, 518.5, 522, 525, 526, 525, 522, 518.5, 518],
    ob: [517, 532, 538, 542, 543, 542, 538, 532, 518]
  }
}
/** 口の中央の、横の位置 */
export const MOUTH_CENTER = 512.5
/** 話すときは、もとの絵よりも控えめに開く */
const AMOUNT = 0.86

/** 名前ごとに値を作る */
export const mapKeys = <K extends string, V>(keys: readonly K[], value: (key: K) => V) =>
  Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, V>

/** 口角の高さをそろえた線。中央の形は変えない */
const levelled = (lips: Lips, line: LipLine) =>
  lips[line].map((y, i) => {
    const edge = Math.abs(i / 4 - 1)
    return y + (lips.cy - lips[line][i < 4 ? 0 : 8]) * edge * edge
  })
const GOALS = mapKeys(SHAPES, (shape) => mapKeys(LIP_LINES, (line) => levelled(LIPS[shape], line)))

/** 音ごとの重みから、いまの口の幅と唇の線を決める */
export function blendLips(weights: LipWeights): { width: number; lines: Lines } {
  const sum = SHAPES.reduce((total, shape) => total + weights[shape], 0)
  const mix = (value: (shape: MouthShape) => number) =>
    lerp(
      value('n'),
      SHAPES.reduce((total, shape) => total + (weights[shape] / sum) * value(shape), 0),
      AMOUNT
    )
  return {
    width: mix((shape) => LIPS[shape].w),
    lines: mapKeys(LIP_LINES, (line) =>
      Array.from({ length: 9 }, (_, i) => mix((shape) => GOALS[shape][line][i]))
    )
  }
}

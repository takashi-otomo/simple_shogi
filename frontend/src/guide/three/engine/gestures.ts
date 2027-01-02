import type { Gesture } from '../../fullbody/engine/gestures'
import { REST_ARM, type Arm, type SideName } from './arms'

export type Triple = readonly [number, number, number]
const ZERO: Triple = [0, 0, 0]
/** ほほえみがふつうの顔。joy は目を細めた笑顔 */
export type Face = 'smile' | 'joy' | 'plain'

/** 行き先の値。書かない値は、前のまま。角度は度 */
export interface Goal {
  /** 背と頭。前へ倒す・左へひねる・左へ傾ける */
  readonly spine?: Triple
  readonly head?: Triple
  readonly left?: Partial<Arm>
  readonly right?: Partial<Arm>
  readonly face?: Face
}
/** その秒に、行き先を変える */
export type Step = readonly [seconds: number, goal: Goal]

/** 値をばねで追う身ぶり。少し行き過ぎて戻る。図は向かって右にあるので、人物の左手で示す */
const nod: Step[] = [
  [0, { head: [11, 0, 0], spine: [2, 0, 0], face: 'smile' }],
  [0.33, { head: [2, 0, 0] }],
  [0.62, { head: [8, 0, 0] }],
  [1, { head: ZERO, spine: ZERO }]
]
const tilt: Step[] = [
  [0, { head: [3, 5, 9], spine: [2, 0, 1], face: 'plain' }],
  [0.1, { right: { upper: [14, 62], fore: [146, 128], twist: 30, curl: 0.55, index: 0.15 } }],
  [2.4, { right: REST_ARM }],
  [2.5, { head: ZERO, spine: ZERO, face: 'smile' }]
]
type Steps = Readonly<Record<Exclude<Gesture, 'wave' | 'joy'>, readonly Step[]>>
export const STEPS: Readonly<Record<'stand' | 'bust', Steps>> = {
  stand: {
    nod,
    tilt,
    showR: [
      [0, { head: [0, 5, -4], spine: [0, 5, 0], face: 'smile' }],
      [0.08, { left: { upper: [44, 32], fore: [84, 30], twist: -60, curl: 0.06, index: 0.02 } }],
      [2.3, { left: REST_ARM }],
      [2.4, { head: ZERO, spine: ZERO }]
    ]
  },
  // 枠に入るように、手を肩の近くまで上げる
  bust: {
    nod,
    tilt,
    showR: [
      [0, { head: [0, 6, -5], spine: [0, 4, 0], face: 'smile' }],
      [0.08, { left: { upper: [8, 70], fore: [150, 92], twist: 62, curl: 0.06, index: 0.02 } }],
      [2.3, { left: REST_ARM }],
      [2.4, { head: ZERO, spine: ZERO }]
    ]
  }
}
/** 人差し指で指す。腕の向きは、相手の場所から決める */
export const POINTING: Goal = {
  head: [0, 4, -3],
  spine: [0, 7, 0],
  face: 'smile',
  left: { twist: 10, curl: 0.95, index: 0.02 }
}

/** 足も使う動きの、ある時刻の姿勢。長さは、脚の長さを 1 とする */
export interface Posture {
  /** 腰の位置と向き */
  readonly hip: Triple
  readonly hipTurn: Triple
  readonly spine: Triple
  readonly head: Triple
  /** 足を、外・上・前へずらす */
  readonly foot: Triple
  /** かかとを上げる角度と、ひざを開く角度 */
  readonly heel: number
  readonly open: number
  readonly left: Arm
  readonly right: Arm
}
/** 書かない値は、前のまま。arms は両腕 */
type Change = Partial<Omit<Posture, SideName>> &
  Partial<Record<SideName | 'arms', Partial<Omit<Arm, 'index'>>>>
export interface Move {
  readonly keys: readonly (readonly [seconds: number, change: Change])[]
  /** 床を蹴る時刻と、上がる速さ（m/秒） */
  readonly hops?: readonly (readonly [seconds: number, speed: number])[]
}

/** 手を振る。ひじを軸にして往復し、毎回 2 割ほど小さくする */
function waving(upper: Arm['upper'], fore: Arm['fore'], swing: number): Move {
  const swings = Array.from({ length: 6 }, (_, i) => {
    const way = (i % 2 ? 1 : -1) * 0.78 ** i
    return [
      0.78 + i * 0.21,
      {
        head: [0, 4, -6 + way],
        left: { upper: [upper[0] + way * 1.5, upper[1]], fore: [fore[0] + way * swing, fore[1]] }
      }
    ] as const satisfies readonly [number, Change]
  })
  return {
    keys: [
      [0, {}],
      [0.12, { hip: [0, -0.015, 0], spine: [2, 0, 0] }],
      [
        0.55,
        {
          hip: ZERO,
          spine: [0, 0, 2],
          head: [0, 4, -6],
          left: { upper, fore, twist: 75, curl: 0.05 }
        }
      ],
      ...swings,
      [2.05, { left: { fore } }],
      [2.75, { spine: ZERO, head: ZERO, left: REST_ARM }],
      [3, {}]
    ]
  }
}

const RAISED: Partial<Arm> = { upper: [40, 48], fore: [150, 62], curl: 0.5 }
const PULLED: Partial<Arm> = { upper: [26, 30], fore: [60, 60], curl: 0.4 }
const LOWERED: Partial<Arm> = { upper: [36, 48], fore: [140, 62] }

/** 足も使う動き。Short は、前の短い衣装の人の分で、浅くしゃがみ、足をそろえて跳ぶ */
export const MOVES = {
  wave: waving([42, 28], [166, 40], 22),
  waveBust: waving([8, 70], [166, 84], 18),
  // 小さく 2 回はねる（6 cm と 3 cm）
  joy: {
    hops: [
      [0.3, 1.085],
      [0.7, 0.77]
    ],
    keys: [
      [0, {}],
      [
        0.18,
        {
          hip: [0, -0.1, -0.03],
          hipTurn: [8, 0, 0],
          spine: [6, 0, 0],
          head: [-4, 0, 0],
          arms: PULLED
        }
      ],
      [
        0.3,
        {
          hip: [0, 0.02, 0],
          hipTurn: ZERO,
          spine: [-3, 0, 0],
          head: [-5, 0, 0],
          heel: 26,
          arms: RAISED
        }
      ],
      [0.52, { hip: [0, -0.01, 0], heel: 12 }],
      [0.6, { hip: [0, -0.07, -0.02], spine: [3, 0, 0], heel: 0, arms: LOWERED }],
      [0.7, { hip: [0, 0.012, 0], spine: [-2, 0, 0], heel: 18, arms: RAISED }],
      [0.86, { hip: [0, -0.01, 0], heel: 8 }],
      [0.96, { hip: [0, -0.05, -0.02], spine: [2, 0, 0], head: ZERO, heel: 0 }],
      [1.25, { hip: ZERO, spine: ZERO }],
      [1.75, { arms: REST_ARM }],
      [2, {}]
    ]
  },
  joyShort: {
    hops: [
      [0.3, 0.9],
      [0.66, 0.6]
    ],
    keys: [
      [0, {}],
      [
        0.18,
        {
          hip: [0, -0.05, -0.01],
          hipTurn: [4, 0, 0],
          spine: [6, 0, 0],
          head: [-4, 0, 0],
          open: 0,
          foot: [-0.03, 0, 0],
          arms: PULLED
        }
      ],
      [
        0.3,
        {
          hip: [0, 0.015, 0],
          hipTurn: ZERO,
          spine: [-3, 0, 0],
          head: [-5, 0, 0],
          heel: 24,
          arms: RAISED
        }
      ],
      [0.485, { hip: [0, -0.008, 0], heel: 10 }],
      [0.57, { hip: [0, -0.04, -0.01], spine: [3, 0, 0], heel: 0, arms: LOWERED }],
      [0.66, { hip: [0, 0.01, 0], spine: [-2, 0, 0], heel: 16, arms: RAISED }],
      [0.79, { hip: [0, -0.008, 0], heel: 6 }],
      [0.9, { hip: [0, -0.03, 0], spine: [2, 0, 0], head: ZERO, heel: 0 }],
      [1.25, { hip: ZERO, spine: ZERO, foot: ZERO, open: 6 }],
      [1.75, { arms: REST_ARM }],
      [2, {}]
    ]
  },
  // 枠の中では、頭が切れないように小さくはねる
  joyBust: {
    hops: [
      [0.26, 0.62],
      [0.52, 0.44]
    ],
    keys: [
      [0, {}],
      [0.15, { hip: [0, -0.035, 0], spine: [3, 0, 0], head: [-2, 0, 0] }],
      [
        0.26,
        {
          hip: ZERO,
          spine: [-1, 0, 0],
          head: [-3, 0, 0],
          arms: { upper: [14, 66], fore: [120, 84], curl: 0.5 }
        }
      ],
      [0.39, { arms: { fore: [150, 88] } }],
      [0.46, { hip: [0, -0.02, 0], spine: [2, 0, 0] }],
      [0.54, { hip: ZERO, spine: ZERO }],
      [0.7, { hip: [0, -0.014, 0], head: ZERO }],
      [0.95, { hip: ZERO }],
      [1.4, {}],
      [1.95, { arms: REST_ARM }],
      [2.2, {}]
    ]
  },
  // せりから飛び出す: しゃがんで上がり、床を蹴って 17 cm 跳び、着地で沈んでから立つ
  leap: {
    hops: [[0.44, 1.83]],
    keys: [
      [
        0,
        {
          hip: [0, -0.2, -0.07],
          hipTurn: [16, 0, 0],
          spine: [14, 0, 0],
          head: [-10, 0, 0],
          arms: { upper: [30, -40], fore: [30, -30] }
        }
      ],
      [
        0.26,
        {
          hip: [0, -0.26, -0.09],
          hipTurn: [20, 0, 0],
          spine: [16, 0, 0],
          head: [-16, 0, 0],
          arms: { upper: [36, -60], fore: [34, -48] }
        }
      ],
      [
        0.44,
        {
          hip: [0, 0.035, 0],
          hipTurn: ZERO,
          spine: [-3, 0, 0],
          head: [-4, 0, 0],
          heel: 34,
          arms: { upper: [84, 46], fore: [112, 52], curl: 0.05 }
        }
      ],
      [
        0.63,
        {
          hip: [0, -0.01, 0],
          foot: [0, 0.05, -0.05],
          heel: 38,
          arms: { upper: [96, 36], fore: [122, 40] }
        }
      ],
      [
        0.813,
        {
          hip: [0, -0.02, -0.01],
          foot: ZERO,
          heel: 16,
          arms: { upper: [74, 42], fore: [84, 50] }
        }
      ],
      [
        1,
        {
          hip: [0, -0.2, -0.07],
          hipTurn: [15, 0, 0],
          spine: [13, 0, 0],
          head: [-8, 0, 0],
          heel: 0,
          arms: { upper: [42, 40], fore: [50, 58] }
        }
      ],
      [1.45, { hip: [0, 0.004, 0], hipTurn: ZERO, spine: [-1, 0, 0], head: ZERO, arms: REST_ARM }],
      [1.75, { hip: ZERO, spine: ZERO }],
      [1.9, {}]
    ]
  },
  leapShort: {
    hops: [[0.44, 1.5]],
    keys: [
      [
        0,
        {
          hip: [0, -0.07, -0.02],
          hipTurn: [5, 0, 0],
          spine: [12, 0, 0],
          head: [-8, 0, 0],
          open: 0,
          foot: [-0.045, 0, 0],
          arms: { upper: [30, -40], fore: [30, -30] }
        }
      ],
      [
        0.26,
        {
          hip: [0, -0.1, -0.03],
          hipTurn: [6, 0, 0],
          spine: [14, 0, 0],
          head: [-12, 0, 0],
          arms: { upper: [36, -60], fore: [34, -48] }
        }
      ],
      [
        0.44,
        {
          hip: [0, 0.02, 0],
          hipTurn: ZERO,
          spine: [-3, 0, 0],
          head: [-4, 0, 0],
          heel: 30,
          arms: { upper: [74, 46], fore: [104, 52], curl: 0.05 }
        }
      ],
      [0.6, { hip: ZERO, heel: 36, arms: { upper: [84, 40], fore: [112, 44] } }],
      [0.746, { hip: [0, -0.01, 0], heel: 16, arms: { upper: [64, 42], fore: [76, 50] } }],
      [
        0.93,
        {
          hip: [0, -0.08, -0.02],
          hipTurn: [5, 0, 0],
          spine: [11, 0, 0],
          head: [-7, 0, 0],
          heel: 0,
          arms: { upper: [40, 40], fore: [48, 58] }
        }
      ],
      [
        1.35,
        {
          hip: [0, 0.003, 0],
          hipTurn: ZERO,
          spine: [-1, 0, 0],
          head: ZERO,
          foot: ZERO,
          arms: REST_ARM
        }
      ],
      [1.7, { hip: ZERO, spine: ZERO, open: 6 }],
      [1.9, {}]
    ]
  }
} satisfies Record<string, Move>
export type MoveName = keyof typeof MOVES

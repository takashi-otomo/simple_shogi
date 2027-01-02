import { RAD } from './geometry'
import { ANGLES, type Control } from './types'

/** 身ぶりで変える値。角度は度、rootX・rootY は絵の px、jump は跳ぶ速さ（px/秒） */
type Change = Partial<Record<Control | 'smile' | 'waving' | 'jump', number>>
/** その秒に、値の行き先を変える */
export type Step = readonly [seconds: number, change: Change]

/**
 * 身ぶり。値はばねで追うので、少し行き過ぎて戻る。
 * 顔 → 頭 → 体・腕の順に 0.05〜0.1 秒ずつ遅らせ、戻りは逆の順にする。往復は 2〜4 割ずつ小さくする
 */
export const GESTURES = {
  wave: [
    [0, { smile: 1, rootY: 5 }],
    [0.06, { headR: 5 }],
    [0.12, { rootY: 0, armRU: 62, armRF: 88, waving: 1 }],
    [1.95, { waving: 0 }],
    [2.05, { armRU: 0, armRF: 0, handR: 0 }],
    [2.15, { headR: 0 }],
    [2.45, { smile: 0 }]
  ],
  showR: [
    [0, { yaw: 0.5, rootY: 4 }],
    [0.06, { headR: 3 }],
    [0.12, { rootY: 0, armRU: 38, armRF: 22, handR: 12 }],
    [1.8, { armRU: 0, armRF: 0, handR: 0 }],
    [1.9, { headR: 0 }],
    [2, { yaw: 0 }]
  ],
  nod: [
    [0, { pitch: 1 }],
    [0.33, { pitch: 0.2 }],
    [0.62, { pitch: 0.8 }],
    [1, { pitch: 0 }]
  ],
  // 小さく 2 回はねる（高さ 約 6 cm と 3 cm）
  joy: [
    [0, { smile: 1 }],
    [0.05, { rootY: 14 }],
    [0.18, { rootY: 0, jump: 818, armLU: 52, armRU: 52, armLF: 38, armRF: 38, pitch: -0.25 }],
    [0.46, { rootY: 8 }],
    [0.56, { rootY: 0, jump: 597 }],
    [1.15, { armLU: 0, armRU: 0, armLF: 0, armRF: 0 }],
    [1.25, { pitch: 0 }],
    [1.8, { smile: 0 }]
  ],
  tilt: [
    [0, { yaw: 0.25 }],
    [0.06, { headR: 14 }],
    [0.14, { chestR: -2, armRU: 5, armRF: 8 }],
    [1.3, { chestR: 0, armRU: 0, armRF: 0 }],
    [1.4, { headR: 0 }],
    [1.5, { yaw: 0 }]
  ]
} satisfies Record<string, Step[]>
export type Gesture = keyof typeof GESTURES

/** せりから飛び出す: しゃがんだまま床まで上がり、さらに沈んで、床を蹴り、着地で沈んでから立つ */
export const LEAP: Step[] = [
  [0, { rootY: 95, bow: 0.5, pitch: 0.3, armLU: -6, armRU: 4, armLF: 4, armRF: 30 }],
  [0.3, { rootY: 115, bow: 0.55, pitch: 0 }],
  [0.41, { rootY: -14, bow: 0, smile: 1, pitch: -0.3, armLU: -3, armRU: 74, armLF: 0, armRF: 52 }],
  [0.48, { jump: 1480 }],
  [0.62, { rootY: 0 }],
  [0.74, { pitch: 0, armRU: 40, armRF: 24 }],
  [0.9, { rootY: 110, bow: 0.4, armLU: 0, armRU: 16, armRF: 10 }],
  [1.06, { rootY: 0, bow: 0 }],
  [1.16, { armRU: 0, armRF: 0 }],
  [1.4, { smile: 0 }]
]
/** 全身で沈む前に、ひざを曲げる */
export const CROUCH: Step[] = [[0, { rootY: 30, bow: 0.2 }]]

const isAngle = (control: string) => (ANGLES as readonly string[]).includes(control)
/** 度で書いた角度を、ラジアンにする */
export const toGoal = (control: string, value: number) => (isAngle(control) ? value * RAD : value)

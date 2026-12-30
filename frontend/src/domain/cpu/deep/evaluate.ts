/** 深く読むときの点の付け方。駒の損得に、玉の周りの利きと、玉と金銀の位置を足す（説明は docs/cpu-player.md） */
import {
  BISHOP,
  CELLS,
  DIRECTIONS,
  KING,
  KNIGHT,
  SLIDES,
  SQUARES,
  STEPS,
  colOf,
  rowOf,
  type DeepBoard
} from './board'
import type { DeepTrial } from './trials'

/** 駒の番号で引く点。歩を 100 とする */
//                       歩   香   桂   銀   金   角   飛   玉  と  成香 成桂 成銀  -   馬    龍
export const BOARD_VALUES = [
  0, 100, 300, 330, 500, 560, 800, 1000, 0, 500, 500, 500, 540, 0, 1150, 1400
]
export const HAND_VALUES = [0, 110, 330, 370, 550, 620, 900, 1120]

/** 玉からの距離（縦と横の大きいほう）で引く、1 つの利きの点 */
export const ATTACK_NEAR_KING = [0, 26, 14, 6, 3, 1, 0, 0, 0]
export const GUARD_NEAR_KING = [0, 12, 7, 3, 1, 0, 0, 0, 0]
/** 玉の隣のマスで、相手の利きが自分の利き（玉を除く）より多いとき */
export const WEAK_SQUARE = 32
/** 相手の利きだけがあり、玉が逃げられないマス */
export const OPEN_SQUARE = 14
/** 利きが 1 つ増えるごとの点（駒の働き） */
export const MOBILITY = 2
/** 金銀と自玉の距離で引く点 */
export const GOLD_NEAR_KING = [0, 28, 20, 8, 0, -6, -10, -14, -16]
/** 手番の点 */
export const TEMPO = 30

/** 攻める側の持ち駒 1 枚ごとに、玉の危なさを 16 分のいくつ増やすか。駒の番号で引く */
const HAND_THREAT = [0, 0, 1, 1, 3, 3, 2, 4]
/** 持ち駒で増やす危なさの上限（16 分の） */
const MAX_HAND_THREAT = 16
/** 攻められている玉が逃げられるマスの数で引く点 */
const FEW_ESCAPES = [70, 36, 14, 0, 0, 0, 0, 0, 0]
/** 終盤とみる度合いの上限 */
const LAST_PHASE = 16

/** 駒の位置の点。自陣の奥から数えた段と、端から数えた筋で引く。ない駒は 0 */
const PLACE_BY_ROW: Readonly<Record<number, readonly number[]>> = {
  1: [0, 0, 0, 2, 4, 8, 0, 0, 0],
  3: [0, 0, 4, 2, -6, -4, 0, 0, 0],
  4: [-6, 0, 4, 8, 10, 8, 6, 4, 0],
  5: [0, 4, 4, 0, -2, 0, 2, 2, 0]
}
const PLACE_BY_EDGE: Readonly<Record<number, readonly number[]>> = {
  3: [-4, 0, 0, 0, 0],
  4: [-6, -2, 0, 2, 3]
}

/** 点の付け方のうち、試している変更を使うか */
export interface Terms {
  readonly hands: boolean
  readonly generals: boolean
  readonly escape: boolean
  readonly place: boolean
  readonly phase: boolean
}
export const termsOf = (trials: readonly DeepTrial[]): Terms => ({
  hands: trials.includes('hands'),
  generals: trials.includes('generals'),
  escape: trials.includes('escape'),
  place: trials.includes('place'),
  phase: trials.includes('phase')
})
const STANDARD = termsOf([])

/** 2 マスの距離 */
const DISTANCE = new Uint8Array(CELLS * CELLS)
for (const a of SQUARES) {
  for (const b of SQUARES) {
    DISTANCE[a * CELLS + b] = Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)))
  }
}

/** 先手の玉の位置の点。奥の段の端寄りがよく、前に出るほど悪い */
export const KING_PLACE = new Int16Array(CELLS)
for (const sq of SQUARES) {
  const fromBack = 8 - rowOf(sq)
  const fromEdge = Math.min(colOf(sq), 8 - colOf(sq))
  KING_PLACE[sq] =
    [0, 6, -20, -60, -90, -110, -110, -110, -110][fromBack] + [10, 30, 30, 8, -20][fromEdge]
}

/** 先手の駒の位置の点。駒の番号 * CELLS + マスで引く */
const PLACE = new Int8Array(16 * CELLS)
for (let type = 1; type < 16; type += 1) {
  for (const sq of SQUARES) {
    const fromEdge = Math.min(colOf(sq), 8 - colOf(sq))
    PLACE[type * CELLS + sq] =
      (PLACE_BY_ROW[type]?.[8 - rowOf(sq)] ?? 0) + (PLACE_BY_EDGE[type]?.[fromEdge] ?? 0)
  }
}

const attacks = [new Uint8Array(CELLS), new Uint8Array(CELLS)]

/** 手番側から見た点 */
export function evaluateDeep(board: DeepBoard, terms: Terms = STANDARD): number {
  const { cells, hands, kings } = board
  const [senteKing, goteKing] = kings
  attacks[0].fill(0)
  attacks[1].fill(0)
  let score = 0
  const phase = terms.phase ? phaseOf(board) : 0
  for (let type = 1; type <= 7; type += 1) {
    score += (hands[type] - hands[8 + type]) * HAND_VALUES[type]
  }
  for (let i = 0; i < 81; i += 1) {
    const from = SQUARES[i]
    const code = cells[from]
    if (code === 0) continue
    const side = code > 0 ? 1 : -1
    const type = code * side
    const own = side === 1 ? senteKing : goteKing
    const other = side === 1 ? goteKing : senteKing
    const map = attacks[side === 1 ? 0 : 1]
    let value = BOARD_VALUES[type]
    if (type === 5 || type === 4 || (type > 8 && type < 13)) {
      if (own) {
        const near = GOLD_NEAR_KING[DISTANCE[own * CELLS + from]]
        value += terms.generals && type !== 5 ? Math.max(0, near) : near
      }
    }
    if (terms.place) value += PLACE[type * CELLS + (side === 1 ? from : 142 - from)]
    if (type === KNIGHT) {
      const ahead = from - 22 * side
      for (let to = ahead - 1; to <= ahead + 1; to += 2) {
        if (cells[to] === 99) continue
        map[to] += 1
        value +=
          MOBILITY +
          ATTACK_NEAR_KING[DISTANCE[other * CELLS + to]] +
          GUARD_NEAR_KING[DISTANCE[own * CELLS + to]]
      }
    } else if (type === KING) {
      // 玉の利きは、守りに数えない
      const place = KING_PLACE[side === 1 ? from : 142 - from]
      // 終盤は、位置の点を半分まで軽くする
      value += phase ? Math.trunc((place * (LAST_PHASE * 2 - phase)) / (LAST_PHASE * 2)) : place
    } else {
      const steps = STEPS[code + 16]
      const slides = SLIDES[code + 16]
      for (let d = 0; d < 8; d += 1) {
        const bit = 1 << d
        if (!((steps | slides) & bit)) continue
        const step = DIRECTIONS[d]
        let to = from
        do {
          to += step
          if (cells[to] === 99) break
          map[to] += 1
          value +=
            MOBILITY +
            ATTACK_NEAR_KING[DISTANCE[other * CELLS + to]] +
            GUARD_NEAR_KING[DISTANCE[own * CELLS + to]]
        } while (slides & bit && cells[to] === 0)
      }
    }
    score += value * side
  }
  if (senteKing) score -= weigh(danger(cells, senteKing, attacks[0], attacks[1], 1, terms), 8)
  if (goteKing) score += weigh(danger(cells, goteKing, attacks[1], attacks[0], -1, terms), 0)
  return score * board.turn + TEMPO

  /** 持ち駒と、序盤か終盤かで、危なさの重みを変える。attacker は攻める側の持ち駒の始まりの位置 */
  function weigh(total: number, attacker: number): number {
    let weighed = total
    if (terms.hands && total > 0) {
      let threat = 0
      for (let type = 2; type <= 7; type += 1) threat += hands[attacker + type] * HAND_THREAT[type]
      weighed += Math.trunc((total * Math.min(MAX_HAND_THREAT, threat)) / 16)
    }
    // 序盤は 4 分の 3、終盤は 4 分の 5
    if (terms.phase) weighed = Math.trunc((weighed * (24 + phase)) / 32)
    return weighed
  }
}

/** どれだけ終盤に近いか（0〜LAST_PHASE）。歩を除く持ち駒と、成った駒の数で決める */
function phaseOf({ cells, hands }: DeepBoard): number {
  let count = 0
  for (let type = 2; type <= 7; type += 1) count += hands[type] + hands[8 + type]
  for (let i = 0; i < 81; i += 1) {
    const code = cells[SQUARES[i]]
    if (code > KING || code < -KING) count += 1
  }
  return Math.min(LAST_PHASE, count * 2)
}

/** 玉の隣の 8 マスの危なさ */
function danger(
  cells: Int8Array,
  king: number,
  own: Uint8Array,
  other: Uint8Array,
  side: number,
  terms: Terms
): number {
  let total = 0
  let escapes = 0
  for (let d = 0; d < 8; d += 1) {
    const sq = king + DIRECTIONS[d]
    if (cells[sq] === 99) continue
    if (other[sq] === 0) {
      if (cells[sq] * side <= 0) escapes += 1
      continue
    }
    if (other[sq] > own[sq]) total += WEAK_SQUARE
    if (cells[sq] * side <= 0) total += OPEN_SQUARE
  }
  if (terms.escape && total > 0) total += FEW_ESCAPES[escapes]
  // 危ないマスが重なるほど、急に寄せられやすくなる
  return total + Math.trunc((total * total) / 256)
}

/** 取り合いの計算に使う点。盤から消え、相手の持ち駒になる分 */
export const EXCHANGE = BOARD_VALUES.map((value, type) =>
  type === KING ? 20_000 : value + (HAND_VALUES[type & 7] ?? 0)
)
export const PROMOTION_GAIN = BOARD_VALUES.map((value, type) =>
  type < KING && type !== 5 && type > 0 ? BOARD_VALUES[type + 8] - value : 0
)
export const isMajor = (type: number): boolean => type === BISHOP || type === 7

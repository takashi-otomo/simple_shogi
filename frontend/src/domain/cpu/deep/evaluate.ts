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

/** 駒の番号で引く点。歩を 100 とする */
//                       歩   香   桂   銀   金   角   飛   玉  と  成香 成桂 成銀  -   馬    龍
export const BOARD_VALUES = [
  0, 100, 300, 330, 500, 560, 800, 1000, 0, 500, 500, 500, 540, 0, 1150, 1400
]
export const HAND_VALUES = [0, 110, 330, 370, 550, 620, 900, 1120]

/** 玉からの距離（縦と横の大きいほう）で引く、1 つの利きの点 */
const ATTACK_NEAR_KING = [0, 26, 14, 6, 3, 1, 0, 0, 0]
const GUARD_NEAR_KING = [0, 12, 7, 3, 1, 0, 0, 0, 0]
/** 玉の隣のマスで、相手の利きが自分の利き（玉を除く）より多いとき */
const WEAK_SQUARE = 32
/** 相手の利きだけがあり、玉が逃げられないマス */
const OPEN_SQUARE = 14
/** 利きが 1 つ増えるごとの点（駒の働き） */
const MOBILITY = 2
/** 金銀と自玉の距離で引く点 */
const GOLD_NEAR_KING = [0, 28, 20, 8, 0, -6, -10, -14, -16]
/** 手番の点 */
const TEMPO = 30

/** 2 マスの距離 */
const DISTANCE = new Uint8Array(CELLS * CELLS)
for (const a of SQUARES) {
  for (const b of SQUARES) {
    DISTANCE[a * CELLS + b] = Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)))
  }
}

/** 先手の玉の位置の点。奥の段の端寄りがよく、前に出るほど悪い */
const KING_PLACE = new Int16Array(CELLS)
for (const sq of SQUARES) {
  const fromBack = 8 - rowOf(sq)
  const fromEdge = Math.min(colOf(sq), 8 - colOf(sq))
  KING_PLACE[sq] =
    [0, 6, -20, -60, -90, -110, -110, -110, -110][fromBack] + [10, 30, 30, 8, -20][fromEdge]
}

const attacks = [new Uint8Array(CELLS), new Uint8Array(CELLS)]

/** 手番側から見た点 */
export function evaluateDeep(board: DeepBoard): number {
  const { cells, hands, kings } = board
  const [senteKing, goteKing] = kings
  attacks[0].fill(0)
  attacks[1].fill(0)
  let score = 0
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
      if (own) value += GOLD_NEAR_KING[DISTANCE[own * CELLS + from]]
    }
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
      value += KING_PLACE[side === 1 ? from : 142 - from]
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
  if (senteKing) score -= danger(cells, senteKing, attacks[0], attacks[1], 1)
  if (goteKing) score += danger(cells, goteKing, attacks[1], attacks[0], -1)
  return score * board.turn + TEMPO
}

/** 玉の隣の 8 マスの危なさ */
function danger(
  cells: Int8Array,
  king: number,
  own: Uint8Array,
  other: Uint8Array,
  side: number
): number {
  let total = 0
  for (let d = 0; d < 8; d += 1) {
    const sq = king + DIRECTIONS[d]
    if (cells[sq] === 99 || other[sq] === 0) continue
    if (other[sq] > own[sq]) total += WEAK_SQUARE
    if (cells[sq] * side <= 0) total += OPEN_SQUARE
  }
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

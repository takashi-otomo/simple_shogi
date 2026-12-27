/** 取り合いの損得を、駒が動く順のとおりに数える */
import {
  DIRECTIONS,
  KNIGHT,
  SLIDES,
  STEPS,
  dropOf,
  fromOf,
  isPromotion,
  squareOf,
  toOf,
  type DeepBoard
} from './board'
import { EXCHANGE, PROMOTION_GAIN } from './evaluate'

/** 2 段先までの、マスの番号の差。桂馬が利く */
const TWO_ROWS = squareOf(2, 0) - squareOf(0, 0)

/** 8 方向それぞれで、次に取りに行ける駒のマスと番号。いなければ番号は 0 */
const nextSquares = new Int32Array(8)
const nextCodes = new Int32Array(8)
/** 取られる駒の点を、取る順に並べたもの */
const values = new Int32Array(40)

/** direction の方向で、from の次にある駒が target に利いていれば覚える。except のマスは空とみなす */
function findNext(
  cells: Int8Array,
  direction: number,
  target: number,
  from: number,
  except: number
): void {
  const step = DIRECTIONS[direction]
  let at = from + step
  while (cells[at] === 0 || at === except) at += step
  const code = cells[at]
  nextSquares[direction] = at
  if (code === 99) {
    nextCodes[direction] = 0
    return
  }
  const reach = at === target + step ? STEPS[code + 16] | SLIDES[code + 16] : SLIDES[code + 16]
  nextCodes[direction] = reach & (1 << (7 - direction)) ? code : 0
}

/** sq に利く、side の側の桂馬の数 */
function countKnights(cells: Int8Array, sq: number, side: number, except: number): number {
  const behind = sq + TWO_ROWS * side
  let count = 0
  for (let at = behind - 1; at <= behind + 1; at += 2) {
    if (at !== except && cells[at] === KNIGHT * side) count += 1
  }
  return count
}

/** move で始まる取り合いの損得。安い駒から取り、いつやめてもよい。取る途中の成りと、ピンは見ない */
export function exchangeGain({ cells, turn }: DeepBoard, move: number): number {
  const to = toOf(move)
  const from = fromOf(move)
  const target = Math.abs(cells[to])
  let mover = dropOf(move) || Math.abs(cells[from])
  let gain = target ? EXCHANGE[target] : 0
  if (isPromotion(move)) {
    gain += PROMOTION_GAIN[mover]
    mover += 8
  }
  for (let d = 0; d < 8; d += 1) findNext(cells, d, to, to, from)
  let senteKnights = countKnights(cells, to, 1, from)
  let goteKnights = countKnights(cells, to, -1, from)

  let count = 0
  let value = EXCHANGE[mover]
  for (let side = -turn; ; side = -side) {
    let best = -1
    let cost = Infinity
    for (let d = 0; d < 8; d += 1) {
      const code = nextCodes[d] * side
      if (code > 0 && EXCHANGE[code] < cost) {
        cost = EXCHANGE[code]
        best = d
      }
    }
    const usesKnight = (side === 1 ? senteKnights : goteKnights) > 0 && EXCHANGE[KNIGHT] < cost
    if (best < 0 && !usesKnight) break
    values[count] = value
    count += 1
    if (usesKnight) {
      value = EXCHANGE[KNIGHT]
      if (side === 1) senteKnights -= 1
      else goteKnights -= 1
    } else {
      value = cost
      findNext(cells, best, to, nextSquares[best], from)
    }
  }
  // 最後に取る側から、取らないほうがよければやめる
  let result = 0
  for (let i = count - 1; i >= 0; i -= 1) result = Math.max(0, values[i] - result)
  return gain - result
}

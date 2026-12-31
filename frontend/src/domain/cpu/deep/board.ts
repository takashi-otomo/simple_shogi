/**
 * 先を深く読むための盤。局面を写さず、1 つの盤を書き換えて戻す。
 * ルールの正は shogi/rules.ts で、合法手が一致することを board.test.ts で確かめている
 */
import type { MoveCommand } from '../../shogi/moveCommand'
import { HAND_ORDER } from '../../shogi/pieces'
import { BOARD_SIZE } from '../../shogi/square'
import type { HandPieceType, Move, Piece, PieceType, Position } from '../../shogi/types'

/** 駒の番号。成り駒は +8。後手の駒は負の数 */
export const PAWN = 1
export const LANCE = 2
export const KNIGHT = 3
export const SILVER = 4
export const GOLD = 5
export const BISHOP = 6
export const ROOK = 7
export const KING = 8
export const PROMOTED = 8
const WALL = 99

const CODES: Readonly<Record<PieceType, number>> = {
  pawn: PAWN,
  lance: LANCE,
  knight: KNIGHT,
  silver: SILVER,
  gold: GOLD,
  bishop: BISHOP,
  rook: ROOK,
  king: KING
}
const HAND_TYPES = Object.fromEntries(HAND_ORDER.map((type) => [CODES[type], type])) as Readonly<
  Record<number, HandPieceType>
>

/** 桂馬が盤の外へ出ても範囲に収まるよう、上下に 2 段、左右に 1 列の壁を付ける */
const WIDTH = BOARD_SIZE + 2
export const CELLS = WIDTH * (BOARD_SIZE + 4)
export const squareOf = (row: number, col: number): number => (row + 2) * WIDTH + col + 1
export const rowOf = (sq: number): number => Math.trunc(sq / WIDTH) - 2
export const colOf = (sq: number): number => (sq % WIDTH) - 1

export const SQUARES: readonly number[] = Array.from({ length: BOARD_SIZE ** 2 }, (_, i) =>
  squareOf(Math.trunc(i / BOARD_SIZE), i % BOARD_SIZE)
)

/** 8 方向。i の逆は 7 - i。先手の前は 1 */
export const DIRECTIONS = [-12, -11, -10, -1, 1, 10, 11, 12] as const
const mask = (...directions: number[]) => directions.reduce((bits, d) => bits | (1 << d), 0)
const DIAGONAL = mask(0, 2, 5, 7)
const STRAIGHT = mask(1, 3, 4, 6)
const GOLD_STEPS = mask(0, 1, 2, 3, 4, 6)

/** 駒の番号 + 16 で引く、1 マスだけ動ける方向と、どこまでも動ける方向 */
export const STEPS = new Uint8Array(33)
export const SLIDES = new Uint8Array(33)
const mirror = (bits: number) => {
  let result = 0
  for (let d = 0; d < 8; d += 1) if (bits & (1 << d)) result |= 1 << (7 - d)
  return result
}
const setMoves = (code: number, steps: number, slides = 0) => {
  STEPS[16 + code] = steps
  SLIDES[16 + code] = slides
  STEPS[16 - code] = mirror(steps)
  SLIDES[16 - code] = mirror(slides)
}
setMoves(PAWN, mask(1))
setMoves(LANCE, 0, mask(1))
setMoves(SILVER, mask(0, 1, 2, 5, 7))
for (const code of [GOLD, 9, 10, 11, 12]) setMoves(code, GOLD_STEPS)
setMoves(BISHOP, 0, DIAGONAL)
setMoves(ROOK, 0, STRAIGHT)
setMoves(KING, 255)
setMoves(BISHOP + PROMOTED, STRAIGHT, DIAGONAL)
setMoves(ROOK + PROMOTED, DIAGONAL, STRAIGHT)

/** 2 マスが縦・横・斜めに並ぶときの方向 + 1。並ばなければ 0 */
export const LINE = new Uint8Array(CELLS * CELLS)
for (const from of SQUARES) {
  for (let d = 0; d < 8; d += 1) {
    for (let k = 1; k < BOARD_SIZE; k += 1) {
      const [row, col] = [rowOf(from), colOf(from)]
      const step = DIRECTIONS[d]
      const dRow = step < -9 ? -1 : step > 9 ? 1 : 0
      const dCol = step - dRow * WIDTH
      const [r, c] = [row + dRow * k, col + dCol * k]
      if (r < 0 || c < 0 || r >= BOARD_SIZE || c >= BOARD_SIZE) break
      LINE[from * CELLS + squareOf(r, c)] = d + 1
    }
  }
}

/** 手は 1 つの整数で表す: 元のマス | 先のマス << 8 | 成り << 16 | 打つ駒 << 17 */
export const fromOf = (move: number): number => move & 255
export const toOf = (move: number): number => (move >> 8) & 255
export const isPromotion = (move: number): boolean => (move & 65536) !== 0
export const dropOf = (move: number): number => move >> 17
const encode = (from: number, to: number, promote: boolean) =>
  from | (to << 8) | (promote ? 65536 : 0)
const encodeDrop = (type: number, to: number) => (to << 8) | (type << 17)

export function encodeCommand(command: MoveCommand): number {
  const to = squareOf(command.to.row, command.to.col)
  return command.kind === 'drop'
    ? encodeDrop(CODES[command.pieceType], to)
    : encode(squareOf(command.from.row, command.from.col), to, command.promote === true)
}

export function decodeMove(move: number): MoveCommand {
  const to = { row: rowOf(toOf(move)), col: colOf(toOf(move)) }
  const drop = dropOf(move)
  if (drop) return { kind: 'drop', pieceType: HAND_TYPES[drop], to }
  const from = { row: rowOf(fromOf(move)), col: colOf(fromOf(move)) }
  return { kind: 'move', from, to, promote: isPromotion(move) }
}

/** 局面を見分けるための乱数の表（種を決めた mulberry32） */
let seed = 20261227
function randomBits(): number {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), seed | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return t ^ (t >>> 14)
}
const randomTable = (size: number) => Int32Array.from({ length: size }, randomBits)
export const PIECE_LOW = randomTable(33 * CELLS)
export const PIECE_HIGH = randomTable(33 * CELLS)
/** 側 × 駒 × 枚数 */
export const HAND_LOW = randomTable(2 * 8 * 19)
export const HAND_HIGH = randomTable(2 * 8 * 19)
export const TURN_LOW = randomBits()
export const TURN_HIGH = randomBits()

const pieceCode = ({ type, owner, promoted }: Piece): number =>
  (CODES[type] + (promoted ? PROMOTED : 0)) * (owner === 'sente' ? 1 : -1)

const MAX_MADE = 1024

export class DeepBoard {
  readonly cells = new Int8Array(CELLS).fill(WALL)
  /** 側（先手 0・後手 1）* 8 + 駒の番号 */
  readonly hands = new Uint8Array(16)
  /** 玉のマス。いなければ 0 */
  readonly kings = new Uint8Array(2)
  /** 手番。先手 1・後手 -1 */
  turn: 1 | -1 = 1
  low = 0
  high = 0
  private readonly captured = new Int8Array(MAX_MADE)
  private made = 0

  constructor(position: Position) {
    for (const sq of SQUARES) this.cells[sq] = 0
    position.board.forEach((cells, row) =>
      cells.forEach((piece, col) => {
        if (piece) this.put(squareOf(row, col), pieceCode(piece))
      })
    )
    for (const side of [0, 1]) {
      const hand = position.hands[side === 0 ? 'sente' : 'gote']
      for (const type of HAND_ORDER) {
        for (let i = 0; i < hand[type]; i += 1) this.addHand(side, CODES[type], 1)
      }
    }
    if (position.turn === 'gote') this.switchTurn()
  }

  private put(sq: number, code: number): void {
    this.cells[sq] = code
    const key = (code + 16) * CELLS + sq
    this.low ^= PIECE_LOW[key]
    this.high ^= PIECE_HIGH[key]
    if (code === KING) this.kings[0] = sq
    else if (code === -KING) this.kings[1] = sq
  }

  private lift(sq: number): void {
    const key = (this.cells[sq] + 16) * CELLS + sq
    this.low ^= PIECE_LOW[key]
    this.high ^= PIECE_HIGH[key]
    this.cells[sq] = 0
  }

  private addHand(side: number, type: number, count: 1 | -1): void {
    const index = side * 8 + type
    const key = index * 19
    this.low ^= HAND_LOW[key + this.hands[index]]
    this.high ^= HAND_HIGH[key + this.hands[index]]
    this.hands[index] += count
    this.low ^= HAND_LOW[key + this.hands[index]]
    this.high ^= HAND_HIGH[key + this.hands[index]]
  }

  /** 手番だけを替える。何も指さない手を試すのにも使う */
  switchTurn(): void {
    this.turn = this.turn === 1 ? -1 : 1
    this.low ^= TURN_LOW
    this.high ^= TURN_HIGH
  }

  make(move: number): void {
    const to = toOf(move)
    const side = this.turn === 1 ? 0 : 1
    const drop = dropOf(move)
    if (drop) {
      this.addHand(side, drop, -1)
      this.put(to, drop * this.turn)
    } else {
      const from = fromOf(move)
      const code = this.cells[from]
      const captured = this.cells[to]
      this.captured[this.made] = captured
      if (captured) {
        this.lift(to)
        this.addHand(side, Math.abs(captured) & 7, 1)
      }
      this.lift(from)
      this.put(to, isPromotion(move) ? code + PROMOTED * this.turn : code)
    }
    this.made += 1
    this.switchTurn()
  }

  unmake(move: number): void {
    this.switchTurn()
    this.made -= 1
    this.undo(move, this.captured[this.made])
  }

  /** 取った駒を渡して、1 手戻す。手番は先に戻しておく */
  private undo(move: number, captured: number): void {
    const to = toOf(move)
    const side = this.turn === 1 ? 0 : 1
    const drop = dropOf(move)
    const code = this.cells[to]
    this.lift(to)
    if (drop) {
      this.addHand(side, drop, 1)
      return
    }
    this.put(fromOf(move), isPromotion(move) ? code - PROMOTED * this.turn : code)
    if (captured) {
      this.put(to, captured)
      this.addHand(side, Math.abs(captured) & 7, -1)
    }
  }

  /** 対局で指された手を戻す。これまでの局面を見分ける値を作るのに使う */
  takeBack(move: Move): void {
    this.switchTurn()
    if (move.kind === 'drop') {
      this.undo(encodeCommand(move), 0)
    } else {
      this.undo(encodeCommand(move), move.captured ? pieceCode(move.captured) : 0)
    }
  }

  /** by の側（1 か -1）の駒が sq に利いているか */
  isAttacked(sq: number, by: number): boolean {
    const { cells } = this
    for (let d = 0; d < 8; d += 1) {
      const step = DIRECTIONS[d]
      const back = 1 << (7 - d)
      let at = sq + step
      let code = cells[at]
      if (code !== 0) {
        if (code !== WALL && code * by > 0 && (STEPS[code + 16] | SLIDES[code + 16]) & back) {
          return true
        }
        continue
      }
      do {
        at += step
        code = cells[at]
      } while (code === 0)
      if (code !== WALL && code * by > 0 && SLIDES[code + 16] & back) return true
    }
    // 先手の桂馬は、2 段下から利く
    const knight = KNIGHT * by
    const behind = sq + 2 * WIDTH * by
    return cells[behind - 1] === knight || cells[behind + 1] === knight
  }

  /** side の側（1 か -1）の玉に、王手がかかっているか */
  isChecked(side: number): boolean {
    const king = this.kings[side === 1 ? 0 : 1]
    return king !== 0 && this.isAttacked(king, -side)
  }

  /** move を指すと王手になるか。指す前に調べる */
  givesCheck(move: number): boolean {
    const king = this.kings[this.turn === 1 ? 1 : 0]
    if (king === 0) return false
    const to = toOf(move)
    const from = fromOf(move)
    const drop = dropOf(move)
    const code =
      (drop || Math.abs(this.cells[from]) + (isPromotion(move) ? PROMOTED : 0)) * this.turn
    if (code === KNIGHT * this.turn) {
      const ahead = to - 2 * WIDTH * this.turn
      if (ahead - 1 === king || ahead + 1 === king) return true
    }
    const direction = LINE[to * CELLS + king]
    if (direction) {
      const bit = 1 << (direction - 1)
      const step = DIRECTIONS[direction - 1]
      if (to + step === king) {
        if ((STEPS[code + 16] | SLIDES[code + 16]) & bit) return true
      } else if (SLIDES[code + 16] & bit) {
        let at = to + step
        while (this.cells[at] === 0 || at === from) at += step
        if (at === king) return true
      }
    }
    if (drop) return false
    // 動いた駒の後ろから、飛び道具が利く
    const line = LINE[king * CELLS + from]
    if (!line || line === LINE[king * CELLS + to]) return false
    const step = DIRECTIONS[line - 1]
    let at = king + step
    while (at === from || (this.cells[at] === 0 && at !== to)) at += step
    const behind = this.cells[at]
    return (
      at !== to &&
      behind !== WALL &&
      behind * this.turn > 0 &&
      at !== king + step &&
      (SLIDES[behind + 16] & (1 << (8 - line))) !== 0
    )
  }

  /**
   * 手番側の手を out の start から並べ、終わりの位置を返す。自玉が取られる手も混ざるので、指した後に確かめる
   * @param kind all: すべて / useful: 成らない得のない手を省く / captures: 駒を取る手と、歩・角・飛の成り
   */
  generate(out: Int32Array, start: number, kind: 'all' | 'useful' | 'captures'): number {
    const { cells, turn } = this
    let end = start
    for (let i = 0; i < 81; i += 1) {
      const from = SQUARES[i]
      const code = cells[from]
      if (code * turn <= 0) continue
      const type = code * turn
      if (type === KNIGHT) {
        const ahead = from - 2 * WIDTH * turn
        end = this.addMove(out, end, from, ahead - 1, type, kind)
        end = this.addMove(out, end, from, ahead + 1, type, kind)
        continue
      }
      const steps = STEPS[code + 16]
      const slides = SLIDES[code + 16]
      for (let d = 0; d < 8; d += 1) {
        const bit = 1 << d
        const step = DIRECTIONS[d]
        if (slides & bit) {
          let to = from + step
          for (; cells[to] === 0; to += step) {
            end = this.addMove(out, end, from, to, type, kind)
          }
          end = this.addMove(out, end, from, to, type, kind)
        } else if (steps & bit) {
          end = this.addMove(out, end, from, from + step, type, kind)
        }
      }
    }
    return kind === 'captures' ? end : this.addDrops(out, end)
  }

  private addMove(
    out: Int32Array,
    start: number,
    from: number,
    to: number,
    type: number,
    kind: 'all' | 'useful' | 'captures'
  ): number {
    const target = this.cells[to]
    if (target === WALL || target * this.turn > 0) return start
    let end = start
    const last = this.turn === 1 ? rowOf(to) : 8 - rowOf(to)
    const canPromote =
      type < KING &&
      type !== GOLD &&
      (last <= 2 || (this.turn === 1 ? rowOf(from) : 8 - rowOf(from)) <= 2)
    const isMajor = type === PAWN || type === BISHOP || type === ROOK
    if (kind === 'captures' && target === 0 && !(canPromote && isMajor)) return end
    if (canPromote) {
      out[end] = encode(from, to, true)
      end += 1
      if (kind !== 'all' && (isMajor || (type === LANCE && last === 1))) return end
      if (((type === PAWN || type === LANCE) && last === 0) || (type === KNIGHT && last <= 1)) {
        return end
      }
    }
    out[end] = encode(from, to, false)
    return end + 1
  }

  private addDrops(out: Int32Array, start: number): number {
    const { cells, turn, hands } = this
    const hand = turn === 1 ? 0 : 8
    let types = 0
    for (let type = PAWN; type <= ROOK; type += 1) if (hands[hand + type]) types |= 1 << type
    if (types === 0) return start
    const king = this.kings[turn === 1 ? 0 : 1]
    /** 王手されているときは、合駒になるマスだけ。null なら、どこでも打てる */
    const blocks = king === 0 ? null : this.blockingSquares(king)
    if (blocks?.length === 0) return start
    let pawnColumns = 0
    for (const sq of SQUARES) if (cells[sq] === PAWN * turn) pawnColumns |= 1 << colOf(sq)
    let end = start
    for (const to of blocks ?? SQUARES) {
      if (cells[to] !== 0) continue
      const last = turn === 1 ? rowOf(to) : 8 - rowOf(to)
      for (let type = PAWN; type <= ROOK; type += 1) {
        if (!(types & (1 << type))) continue
        if (last === 0 && type <= KNIGHT) continue
        if (last === 1 && type === KNIGHT) continue
        if (type === PAWN && pawnColumns & (1 << colOf(to))) continue
        out[end] = encodeDrop(type, to)
        end += 1
      }
    }
    return end
  }

  /** 王手を合駒で防げるマス。王手されていなければ null、防げなければ空 */
  private blockingSquares(king: number): readonly number[] | null {
    const { cells, turn } = this
    let result: number[] | null = null
    for (let d = 0; d < 8; d += 1) {
      const step = DIRECTIONS[d]
      const back = 1 << (7 - d)
      const between: number[] = []
      let at = king + step
      while (cells[at] === 0) {
        between.push(at)
        at += step
      }
      const code = cells[at]
      if (code === WALL || code * turn > 0) continue
      const reach = between.length === 0 ? STEPS[code + 16] | SLIDES[code + 16] : SLIDES[code + 16]
      if (!(reach & back)) continue
      // 両王手は、合駒では防げない
      if (result) return []
      result = between
    }
    const ahead = king - 2 * WIDTH * turn
    const knight = -KNIGHT * turn
    if (cells[ahead - 1] === knight || cells[ahead + 1] === knight) return []
    return result
  }

  /** 指した直後の局面で、その手が反則だったか（自玉が取られる手と、打ち歩詰め） */
  wasIllegal(move: number, buffer: Int32Array, start: number): boolean {
    if (this.isChecked(-this.turn)) return true
    return dropOf(move) === PAWN && this.isChecked(this.turn) && !this.hasReply(buffer, start)
  }

  private hasReply(buffer: Int32Array, start: number): boolean {
    const end = this.generate(buffer, start, 'useful')
    for (let i = start; i < end; i += 1) {
      this.make(buffer[i])
      const legal = !this.isChecked(-this.turn)
      this.unmake(buffer[i])
      if (legal) return true
    }
    return false
  }
}

/** 駒落ち（ハンデ）。上手（うわて）は後手の側で、決まった駒を除いて先に指す */
import { cloneBoard, createInitialPosition } from './board'
import type { Position, Square } from './types'

/** 上手（後手の側）の駒の初めの位置 */
const ROOK: Square = { row: 1, col: 1 }
const BISHOP: Square = { row: 1, col: 7 }
/** 一段目の左右の同じ駒。左は上手から見た左（１筋の側） */
const backPair = (fromEdge: number): readonly [left: Square, right: Square] => [
  { row: 0, col: 8 - fromEdge },
  { row: 0, col: fromEdge }
]
const LANCES = backPair(0)
const KNIGHTS = backPair(1)
const SILVERS = backPair(2)
const GOLDS = backPair(3)

const TWO = [ROOK, BISHOP]
const FOUR = [...TWO, ...LANCES]
const SIX = [...FOUR, ...KNIGHTS]
const EIGHT = [...SIX, ...SILVERS]

const DEFINITIONS = {
  lance: { name: '香落ち', removed: [LANCES[0]] },
  bishop: { name: '角落ち', removed: [BISHOP] },
  rook: { name: '飛車落ち', removed: [ROOK] },
  rookLance: { name: '飛香落ち', removed: [ROOK, LANCES[0]] },
  two: { name: '二枚落ち', removed: TWO },
  four: { name: '四枚落ち', removed: FOUR },
  six: { name: '六枚落ち', removed: SIX },
  eight: { name: '八枚落ち', removed: EIGHT },
  ten: { name: '十枚落ち', removed: [...EIGHT, ...GOLDS] }
} as const satisfies Record<string, { name: string; removed: readonly Square[] }>

export type Handicap = keyof typeof DEFINITIONS

/** 選べる駒落ち。落とす駒の少ない順 */
export const HANDICAPS = Object.keys(DEFINITIONS) as readonly Handicap[]

export const isHandicap = (value: unknown): value is Handicap =>
  HANDICAPS.some((handicap) => handicap === value)

export const handicapName = (handicap: Handicap): string => DEFINITIONS[handicap].name

/** 開始の局面。null は平手 */
export function handicapPosition(handicap: Handicap | null): Position {
  const position = createInitialPosition()
  if (handicap === null) return position
  const board = cloneBoard(position.board)
  for (const { row, col } of DEFINITIONS[handicap].removed) board[row][col] = null
  return { ...position, board, turn: 'gote' }
}

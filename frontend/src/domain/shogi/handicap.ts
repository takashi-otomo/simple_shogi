/** 駒落ち（ハンデ）。上手（うわて）は後手の側で、決まった駒を除いて先に指す */
import { cloneBoard, createInitialPosition } from './board'
import { playerName } from './pieces'
import type { Player, Position, Square } from './types'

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
  lance: { name: '香落ち', text: '左の香', removed: [LANCES[0]] },
  bishop: { name: '角落ち', text: '角', removed: [BISHOP] },
  rook: { name: '飛車落ち', text: '飛車', removed: [ROOK] },
  rookLance: { name: '飛香落ち', text: '飛車と左の香', removed: [ROOK, LANCES[0]] },
  two: { name: '二枚落ち', text: '飛車と角', removed: TWO },
  four: { name: '四枚落ち', text: '飛車・角と、両方の香', removed: FOUR },
  six: { name: '六枚落ち', text: '飛車・角と、両方の香・桂', removed: SIX },
  eight: { name: '八枚落ち', text: '飛車・角と、両方の香・桂・銀', removed: EIGHT },
  ten: { name: '十枚落ち', text: '玉と歩のほかのすべての駒', removed: [...EIGHT, ...GOLDS] }
} as const satisfies Record<string, { name: string; text: string; removed: readonly Square[] }>

export type Handicap = keyof typeof DEFINITIONS

/** 選べる駒落ち。落とす駒の少ない順 */
export const HANDICAPS = Object.keys(DEFINITIONS) as readonly Handicap[]

export const isHandicap = (value: unknown): value is Handicap =>
  HANDICAPS.some((handicap) => handicap === value)

export const handicapName = (handicap: Handicap): string => DEFINITIONS[handicap].name

/** 落とす駒の言い方（例: 飛車と角） */
export const removedText = (handicap: Handicap): string => DEFINITIONS[handicap].text

/** 対局者の呼び方。駒落ちでは、先手の側が「下手」、後手の側が「上手」 */
export function sideTitle(player: Player, handicap: Handicap | null | undefined): string {
  if (!handicap) return playerName(player)
  return player === 'sente' ? '下手' : '上手'
}

/** 開始の局面。null は平手 */
export function handicapPosition(handicap: Handicap | null): Position {
  const position = createInitialPosition()
  if (handicap === null) return position
  const board = cloneBoard(position.board)
  for (const { row, col } of DEFINITIONS[handicap].removed) board[row][col] = null
  return { ...position, board, turn: 'gote' }
}

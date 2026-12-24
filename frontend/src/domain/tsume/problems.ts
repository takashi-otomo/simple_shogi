import { COMPOSED_ROWS } from './composedProblems'
import type { HandPieceType } from '../shogi/types'
import type { TsumeLevel, TsumeProblem } from './types'

/**
 * 詰将棋の問題（自作。作り方と条件は docs/tsume-composition.md）。
 * 手で選んだ 10 問のあとに、プログラムで作った問題（composedProblems.ts）を手数ごとに続ける
 */
const HAND_PICKED_ONE: readonly TsumeProblem[] = [
  {
    // 頭金: 歩に支えられた金を、玉の頭に打つ
    id: 'one-move-01',
    attackers: ['pawn 23'],
    defenders: ['king 21'],
    hand: ['gold'],
    solution: ['gold*22'],
    level: 1
  },
  {
    // 龍が逃げ道をふさぎ、桂で離れた所から王手する
    id: 'one-move-02',
    attackers: ['rook+ 32'],
    defenders: ['king 11'],
    hand: ['knight'],
    solution: ['knight*23'],
    level: 1
  },
  {
    // 離れた龍の利きに支えられた銀を打つ
    id: 'one-move-03',
    attackers: ['rook+ 12'],
    defenders: ['king 31'],
    hand: ['silver'],
    solution: ['silver*42'],
    level: 1
  },
  {
    // 銀が成って詰ます。成らないと逃げられる
    id: 'one-move-04',
    attackers: ['bishop+ 44', 'silver 33'],
    defenders: ['king 21'],
    hand: [],
    solution: ['3322+'],
    level: 2
  },
  {
    // 桂は成らずに王手する。成ると詰まない
    id: 'one-move-05',
    attackers: ['knight 35', 'rook 32'],
    defenders: ['king 51', 'pawn 41', 'knight 61'],
    hand: [],
    solution: ['3543='],
    level: 2
  }
]

const HAND_PICKED_THREE: readonly TsumeProblem[] = [
  {
    // 歩の成り捨て: と金を取らせて玉を呼び出し、龍の利きを通して頭に銀を打つ
    id: 'three-move-01',
    attackers: ['rook+ 42', 'pawn 22'],
    defenders: ['king 11'],
    hand: ['silver'],
    solution: ['2221', '1121', 'silver*12'],
    level: 2
  },
  {
    // 銀の打ち捨て: 斜め後ろから打って取らせ、玉を下段へ落として角の利きに金を打つ
    id: 'three-move-02',
    attackers: ['bishop 33'],
    defenders: ['king 12'],
    hand: ['silver', 'gold'],
    solution: ['silver*21', '1221', 'gold*22'],
    level: 3
  },
  {
    // 銀不成の捨て駒: 金を取りながら成らずに王手し、玉に取らせてから取った金を打つ
    id: 'three-move-03',
    attackers: ['silver 14', 'silver 32', 'pawn 23'],
    defenders: ['king 12', 'gold 21'],
    hand: [],
    solution: ['3221=', '1221', 'gold*22'],
    level: 3
  },
  {
    // 桂の打ち捨て: 守りの金に取らせて玉の横から離し、空いた所に金を打つ
    id: 'three-move-04',
    attackers: ['gold 33'],
    defenders: ['king 31', 'gold 22'],
    hand: ['knight', 'gold'],
    solution: ['knight*23', '2223', 'gold*32'],
    level: 3
  },
  {
    // 角の成り捨て: 大駒を取らせて玉を銀の利きの前へ呼び、頭に金を打つ
    id: 'three-move-05',
    attackers: ['silver 11', 'lance 53', 'bishop 54'],
    defenders: ['king 31', 'silver 23', 'knight 33'],
    hand: ['gold'],
    solution: ['5421+', '3121', 'gold*22'],
    level: 4
  }
]

const list = (text: string) => (text === '' ? [] : text.split(','))

/** 1 行を問題にする。形式は composedProblems.ts を参照 */
function parseRow(name: string, row: string): TsumeProblem {
  const [attackers, defenders, hand, solution, level, number] = row.split(';')
  if (!/^[1-9]\d*$/.test(number ?? '')) throw new Error(`番号がありません: ${row}`)
  return {
    id: `${name}-move-${number.padStart(2, '0')}`,
    attackers: list(attackers),
    defenders: list(defenders),
    hand: list(hand) as HandPieceType[],
    solution: solution.split(' '),
    level: Number(level) as TsumeLevel
  }
}

/** 手数ごとの問題。画面の「第 N 問」は並び順で決まり、id は行に書いた番号で決まる */
export function problemsOf(
  name: string,
  rows: readonly string[],
  handPicked: readonly TsumeProblem[] = []
): readonly TsumeProblem[] {
  return [...handPicked, ...rows.map((row) => parseRow(name, row))]
}

export const ONE_MOVE_PROBLEMS = problemsOf('one', COMPOSED_ROWS[1], HAND_PICKED_ONE)
export const THREE_MOVE_PROBLEMS = problemsOf('three', COMPOSED_ROWS[3], HAND_PICKED_THREE)

/** 解いていく順に並べた、すべての問題 */
export const TSUME_PROBLEMS: readonly TsumeProblem[] = [
  ...ONE_MOVE_PROBLEMS,
  ...THREE_MOVE_PROBLEMS,
  ...problemsOf('five', COMPOSED_ROWS[5]),
  ...problemsOf('seven', COMPOSED_ROWS[7]),
  ...problemsOf('nine', COMPOSED_ROWS[9]),
  ...problemsOf('eleven', COMPOSED_ROWS[11]),
  ...problemsOf('thirteen', COMPOSED_ROWS[13])
]

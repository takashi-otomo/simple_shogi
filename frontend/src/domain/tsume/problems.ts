import type { TsumeProblem } from './types'

/**
 * 1 手詰の問題（自作。作り方と条件は docs/tsume-composition.md）。やさしい順に並べる。
 * 余詰・駒余り・不要な駒がないことは tsume.test.ts で確かめる
 */
export const TSUME_PROBLEMS: readonly TsumeProblem[] = [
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

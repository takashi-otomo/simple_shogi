import { describe, expect, it } from 'vitest'
import { makePosition, sq } from '../../test/fixtures'
import { createInitialPosition } from './board'
import { judgeRepetition, positionKey } from './repetition'
import type { KifuEntry, Player, Position } from './types'

const ROWS = [
  '・ ・ ・ ・ v王 ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ^銀 ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ・ ・ ・ ・ ・',
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]

const base = () => makePosition({ rows: ROWS, senteHand: { pawn: 1 } })

/** 5 段目（銀のある行）を差し替えた局面 */
const withMiddle = (line: string): Position =>
  makePosition({ rows: ROWS.map((r, i) => (i === 4 ? line : r)), senteHand: { pawn: 1 } })

describe('positionKey', () => {
  it('同じ局面なら同じ文字列になる', () => {
    expect(positionKey(base())).toBe(positionKey(base()))
    expect(positionKey(createInitialPosition())).toBe(positionKey(createInitialPosition()))
  })

  it('文字列の形（盤・持ち駒・手番の並び）が変わらない', () => {
    const position = makePosition({
      rows: ROWS.map((r, i) => (i === 4 ? '・ ・ ・ ・ ^全 ・ ・ ・ ・' : r)),
      senteHand: { rook: 1, bishop: 2, gold: 3, silver: 4, knight: 5, lance: 6, pawn: 7 },
      goteHand: { pawn: 1 },
      turn: 'gote'
    })
    const empty = ',,,,,,,,'
    expect(positionKey(position)).toBe(
      [
        [',,,,gote:king,,,,', empty, empty, empty, ',,,,sente:silver+,,,,'],
        [empty, empty, empty, ',,,,sente:king,,,,']
      ]
        .flat()
        .join('/') + ' 1,2,3,4,5,6,7/0,0,0,0,0,0,1 gote'
    )
  })

  it.each<[string, Position]>([
    ['駒の位置', withMiddle('・ ・ ・ ^銀 ・ ・ ・ ・ ・')],
    ['駒の種類', withMiddle('・ ・ ・ ・ ^金 ・ ・ ・ ・')],
    ['駒の持ち主', withMiddle('・ ・ ・ ・ v銀 ・ ・ ・ ・')],
    ['成り', withMiddle('・ ・ ・ ・ ^全 ・ ・ ・ ・')],
    ['持ち駒の枚数', makePosition({ rows: ROWS, senteHand: { pawn: 2 } })],
    ['持ち駒の持ち主', makePosition({ rows: ROWS, goteHand: { pawn: 1 } })],
    ['持ち駒の種類', makePosition({ rows: ROWS, senteHand: { lance: 1 } })],
    ['手番', makePosition({ rows: ROWS, senteHand: { pawn: 1 }, turn: 'gote' })]
  ])('%sが違えば違う文字列になる', (_label, other) => {
    expect(positionKey(other)).not.toBe(positionKey(base()))
  })
})

/** 判定に使うのは手番と王手の有無だけなので、指し手の中身はダミー */
function entry(player: Player, check: boolean): KifuEntry {
  return {
    move: { kind: 'drop', player, to: sq('55'), pieceType: 'pawn' },
    notation: '',
    forcedPromotion: false,
    check
  }
}

/** A→B→C→D→A を cycles 回繰り返した履歴と棋譜。checks は 1 周 4 手の王手の有無 */
function repeated(cycles: number, checks: boolean[], first: Player = 'sente') {
  const second: Player = first === 'sente' ? 'gote' : 'sente'
  const kifu = Array.from({ length: cycles * 4 }, (_, i) =>
    entry(i % 2 === 0 ? first : second, checks[i % 4])
  )
  const history = Array.from({ length: cycles * 4 + 1 }, (_, i) => 'ABCD'[i % 4])
  return { history, kifu }
}

const judge = ({ history, kifu }: ReturnType<typeof repeated>) => judgeRepetition(history, kifu)

const QUIET = [false, false, false, false]

describe('judgeRepetition', () => {
  it('開始局面だけなら none', () => {
    expect(judgeRepetition(['A'], [])).toEqual({ kind: 'none' })
  })

  it('同一局面が 3 回なら none', () => {
    expect(judge(repeated(2, QUIET))).toEqual({ kind: 'none' })
  })

  it('同一局面が 4 回で draw', () => {
    expect(judge(repeated(3, QUIET))).toEqual({ kind: 'draw' })
  })

  it('3 回までは連続王手でも none', () => {
    expect(judge(repeated(2, [true, false, true, false]))).toEqual({ kind: 'none' })
  })

  it.each<Player>(['sente', 'gote'])('%s の連続王手はその側の反則負け', (player) => {
    expect(judge(repeated(3, [true, false, true, false], player))).toEqual({
      kind: 'perpetualCheck',
      loser: player
    })
  })

  it.each<Player>(['sente', 'gote'])('%s が後から指す側でも連続王手を判定する', (first) => {
    expect(judge(repeated(3, [false, true, false, true], first))).toEqual({
      kind: 'perpetualCheck',
      loser: first === 'sente' ? 'gote' : 'sente'
    })
  })

  it('両者とも王手でない手を含めば draw', () => {
    expect(judge(repeated(3, [true, true, false, false]))).toEqual({ kind: 'draw' })
  })

  it('両者の手がすべて王手なら draw', () => {
    expect(judge(repeated(3, [true, true, true, true]))).toEqual({ kind: 'draw' })
  })

  it('現在の局面が最初に現れるより前の手は判定に含めない', () => {
    const { history, kifu } = repeated(3, [true, false, true, false])
    expect(
      judgeRepetition(
        ['X', 'Y', ...history],
        [entry('sente', false), entry('gote', false), ...kifu]
      )
    ).toEqual({ kind: 'perpetualCheck', loser: 'sente' })
  })
})

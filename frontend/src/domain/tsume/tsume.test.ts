import { describe, expect, it } from 'vitest'
import { pieceAt } from '../shogi/board'
import { HAND_ORDER } from '../shogi/pieces'
import { getLegalDropTargets, getLegalMoveTargets, isInCheck } from '../shogi/rules'
import { parseMoveCode } from '../shogi/moveCode'
import { ALL_SQUARES } from '../shogi/square'
import type { MoveCommand } from '../shogi/moveCommand'
import type { Position } from '../shogi/types'
import { TSUME_PROBLEMS } from './problems'
import { judgeAnswer, tsumePosition } from './tsume'
import type { TsumeProblem } from './types'

/** 頭金: ５二に金を打てば詰む */
const ATAMAKIN: TsumeProblem = {
  id: 'test',
  attackers: ['pawn 53'],
  defenders: ['king 51'],
  hand: ['gold'],
  answer: 'gold*52'
}

/** 手番側が選べる手の指定をすべて挙げる（成りを選べるかは区別せず、両方を挙げる） */
function allCommands(position: Position): MoveCommand[] {
  const moves = ALL_SQUARES.flatMap((from) =>
    getLegalMoveTargets(position, from).flatMap((to): MoveCommand[] => [
      { kind: 'move', from, to, promote: true },
      { kind: 'move', from, to, promote: false }
    ])
  )
  const drops = HAND_ORDER.flatMap((pieceType) =>
    getLegalDropTargets(position, pieceType).map((to): MoveCommand => ({
      kind: 'drop',
      pieceType,
      to
    }))
  )
  return [...moves, ...drops]
}

/** 詰む手。成りを選べない手は、promote の違いだけの 2 件を 1 件にまとめる */
function matingMoves(problem: TsumeProblem): string[] {
  const position = tsumePosition(problem)
  const found = allCommands(position).flatMap((command) => {
    const result = judgeAnswer(problem, command)
    return result.kind === 'correct' ? [result.entry.notation] : []
  })
  return [...new Set(found)]
}

describe('tsumePosition', () => {
  it('攻方を先手、玉方を後手として並べ、先手の番にする', () => {
    const position = tsumePosition({ ...ATAMAKIN, attackers: ['pawn 53', 'rook+ 28'] })
    expect(position.turn).toBe('sente')
    expect(pieceAt(position.board, { row: 0, col: 4 })).toEqual({
      type: 'king',
      owner: 'gote',
      promoted: false
    })
    expect(pieceAt(position.board, { row: 7, col: 7 })).toEqual({
      type: 'rook',
      owner: 'sente',
      promoted: true
    })
    expect(position.hands.sente.gold).toBe(1)
  })

  it('盤にも攻方の持ち駒にもない駒は、すべて玉方の持ち駒になる', () => {
    expect(tsumePosition(ATAMAKIN).hands.gote).toEqual({
      rook: 2,
      bishop: 2,
      gold: 3,
      silver: 4,
      knight: 4,
      lance: 4,
      pawn: 17
    })
  })

  it('同じマスに 2 枚置く・枚数を超える・書き方が違う問題はエラーにする', () => {
    expect(() => tsumePosition({ ...ATAMAKIN, attackers: ['pawn 51'] })).toThrow()
    expect(() => tsumePosition({ ...ATAMAKIN, hand: ['rook', 'rook', 'rook'] })).toThrow()
    expect(() => tsumePosition({ ...ATAMAKIN, attackers: ['tokin 53'] })).toThrow()
  })
})

describe('judgeAnswer', () => {
  it('詰む手は正解', () => {
    expect(judgeAnswer(ATAMAKIN, parseMoveCode('gold*52'))).toMatchObject({
      kind: 'correct',
      entry: { notation: '▲５二金打' }
    })
  })

  it('王手でも詰まない手と、王手でない手は不正解', () => {
    expect(judgeAnswer(ATAMAKIN, parseMoveCode('gold*41')).kind).toBe('incorrect')
    expect(judgeAnswer(ATAMAKIN, parseMoveCode('gold*99')).kind).toBe('incorrect')
  })

  it('指せない手は不正解にせず、指せないと返す', () => {
    expect(judgeAnswer(ATAMAKIN, parseMoveCode('gold*51'))).toEqual({
      kind: 'rejected',
      reason: 'illegal'
    })
  })

  it('成りを選べる手で指定がなければ、選択が要ると返す', () => {
    expect(judgeAnswer(ATAMAKIN, parseMoveCode('5352'))).toEqual({
      kind: 'rejected',
      reason: 'promotionChoiceRequired'
    })
  })
})

describe('1 手詰の問題', () => {
  it('5 問あり、id は重ならない', () => {
    expect(TSUME_PROBLEMS).toHaveLength(5)
    expect(new Set(TSUME_PROBLEMS.map(({ id }) => id)).size).toBe(5)
  })

  describe.each(TSUME_PROBLEMS)('$id', (problem) => {
    it('正解の手で詰み、ほかに詰む手がない', () => {
      const result = judgeAnswer(problem, parseMoveCode(problem.answer))
      expect(result.kind).toBe('correct')
      expect(matingMoves(problem)).toHaveLength(1)
    })

    it('はじめは玉に王手がかかっておらず、詰んだとき攻方の持ち駒が余らない', () => {
      expect(isInCheck(tsumePosition(problem).board, 'gote')).toBe(false)
      const result = judgeAnswer(problem, parseMoveCode(problem.answer))
      if (result.kind !== 'correct') throw new Error('正解になりません')
      expect(Object.values(result.position.hands.sente).every((count) => count === 0)).toBe(true)
    })

    it('玉のほかに、なくてもよい駒がない', () => {
      const without = (list: readonly string[], i: number) => list.filter((_, j) => j !== i)
      const reduced = [
        ...problem.attackers.map((_, i) => ({
          ...problem,
          attackers: without(problem.attackers, i)
        })),
        ...problem.defenders.flatMap((piece, i) =>
          piece.startsWith('king') ? [] : [{ ...problem, defenders: without(problem.defenders, i) }]
        )
      ]
      for (const smaller of reduced) {
        const stillSame =
          !isInCheck(tsumePosition(smaller).board, 'gote') &&
          judgeAnswer(smaller, parseMoveCode(problem.answer)).kind === 'correct' &&
          matingMoves(smaller).length === 1
        expect(stillSame).toBe(false)
      }
    })
  })
})

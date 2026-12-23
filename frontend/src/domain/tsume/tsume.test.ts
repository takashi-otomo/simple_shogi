import { describe, expect, it } from 'vitest'
import { pieceAt } from '../shogi/board'
import { isInCheck } from '../shogi/rules'
import { encodeMove, parseMoveCode } from '../shogi/moveCode'
import { ONE_MOVE_PROBLEMS } from './problems'
import { judgeTsume, tsumeGame, tsumePosition } from './tsume'
import { allCommands, answer, ruleLevel } from '../../test/tsume'
import type { TsumeProblem } from './types'

/** 頭金: ５二に金を打てば詰む */
const ATAMAKIN: TsumeProblem = {
  id: 'test',
  attackers: ['pawn 53'],
  defenders: ['king 51'],
  hand: ['gold'],
  solution: ['gold*52'],
  level: 1
}

/** 詰む手。成りを選べない手は、promote の違いだけの 2 件を 1 件にまとめる */
function matingMoves(problem: TsumeProblem): string[] {
  const position = tsumePosition(problem)
  const found = allCommands(position).flatMap((command) => {
    const { status, entry } = answer(problem, command)
    return status === 'correct' ? [encodeMove(entry.move)] : []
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

describe('judgeTsume', () => {
  it('まだ指していなければ、解いている途中', () => {
    expect(judgeTsume(ATAMAKIN, tsumeGame(ATAMAKIN))).toBe('solving')
  })

  it('詰む手は正解', () => {
    const { status, entry } = answer(ATAMAKIN, parseMoveCode('gold*52'))
    expect(status).toBe('correct')
    expect(entry.notation).toBe('▲５二金打')
  })

  it('王手でも詰まない手と、王手でない手は不正解', () => {
    expect(answer(ATAMAKIN, parseMoveCode('gold*41')).status).toBe('incorrect')
    expect(answer(ATAMAKIN, parseMoveCode('gold*99')).status).toBe('incorrect')
  })
})

describe('1 手詰の問題', () => {
  it('35 問あり、id は重ならない', () => {
    expect(ONE_MOVE_PROBLEMS).toHaveLength(35)
    expect(new Set(ONE_MOVE_PROBLEMS.map(({ id }) => id)).size).toBe(35)
  })

  describe.each(ONE_MOVE_PROBLEMS)('$id', (problem) => {
    it('正解の手で詰み、ほかに詰む手がない', () => {
      expect(problem.solution).toHaveLength(1)
      expect(answer(problem, parseMoveCode(problem.solution[0])).status).toBe('correct')
      expect(matingMoves(problem)).toEqual(problem.solution)
    })

    it('はじめは玉に王手がかかっておらず、詰んだとき攻方の持ち駒が余らない', () => {
      expect(isInCheck(tsumePosition(problem).board, 'gote')).toBe(false)
      const { game } = answer(problem, parseMoveCode(problem.solution[0]))
      expect(Object.values(game.position.hands.sente).every((count) => count === 0)).toBe(true)
    })

    it('難易度が、ルールで決まる段階と同じ', () => {
      expect(problem.level).toBe(ruleLevel(problem))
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
          matingMoves(smaller).join() === problem.solution[0]
        expect(stillSame).toBe(false)
      }
    })
  })
})

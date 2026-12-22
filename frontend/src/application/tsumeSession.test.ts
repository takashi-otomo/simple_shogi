import { describe, expect, it } from 'vitest'
import { parseSquare } from '../domain/shogi/square'
import type { TsumeProblem } from '../domain/tsume/types'
import { createTsumeSession, tsumeSessionReducer, type TsumeSession } from './tsumeSession'

const GOLD: TsumeProblem = {
  id: 'gold',
  attackers: ['pawn 53'],
  defenders: ['king 51'],
  hand: ['gold'],
  solution: ['gold*52'],
  level: 1
}
/** 銀が成れば詰む。成らないと詰まない */
const PROMOTE: TsumeProblem = {
  id: 'promote',
  attackers: ['bishop+ 44', 'silver 33'],
  defenders: ['king 21'],
  hand: [],
  solution: ['3322+'],
  level: 2
}

const square = (session: TsumeSession, code: string) =>
  tsumeSessionReducer(session, { type: 'SELECT_SQUARE', square: parseSquare(code) })
const dropGold = (session: TsumeSession, code: string) =>
  square(tsumeSessionReducer(session, { type: 'SELECT_HAND', pieceType: 'gold' }), code)

describe('tsumeSession（1 手詰）', () => {
  it('問題の局面から始まり、先手の駒を選ぶと移動先が出る', () => {
    const session = createTsumeSession(PROMOTE)
    expect(session.status).toBe('solving')
    expect(square(session, '33').play.legalTargets).toContainEqual(parseSquare('22'))
  })

  it('詰む手を指すと正解になる', () => {
    const session = dropGold(createTsumeSession(GOLD), '52')
    expect(session.status).toBe('correct')
    expect(session.play.game.kifu.map(({ notation }) => notation)).toEqual(['▲５二金打'])
  })

  it('詰まない手を指すと不正解になり、それ以上は指せない', () => {
    const wrong = dropGold(createTsumeSession(GOLD), '41')
    expect(wrong.status).toBe('incorrect')
    expect(square(wrong, '51')).toBe(wrong)
  })

  it('指せないマスを押しても、答えに数えない', () => {
    expect(dropGold(createTsumeSession(GOLD), '51').status).toBe('solving')
  })

  it('成りを選べる手は、選ぶまで答えに数えない', () => {
    const pending = square(square(createTsumeSession(PROMOTE), '33'), '22')
    expect(pending.status).toBe('solving')
    expect(pending.play.pendingPromotion).not.toBeNull()
    const choose = (promote: boolean) =>
      tsumeSessionReducer(pending, { type: 'CHOOSE_PROMOTION', promote }).status
    expect(choose(true)).toBe('correct')
    expect(choose(false)).toBe('incorrect')
  })

  it('もう一度で同じ問題の初めに戻り、問題を選ぶとその問題の初めになる', () => {
    const wrong = dropGold(createTsumeSession(GOLD), '41')
    expect(tsumeSessionReducer(wrong, { type: 'RETRY' })).toEqual(createTsumeSession(GOLD))
    expect(tsumeSessionReducer(wrong, { type: 'OPEN', problem: PROMOTE })).toEqual(
      createTsumeSession(PROMOTE)
    )
  })
})

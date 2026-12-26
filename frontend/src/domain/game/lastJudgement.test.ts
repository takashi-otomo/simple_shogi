/**
 * 歩を打たれた側の唯一の逃げ方が、連続王手の千日手で負けになる場合（詰将棋「最後の審判」の論点。#174）。
 * 公式の対局規則に決まりがないので、打ち歩詰めとせず、歩は打てることに決めた（docs/feature-spec.md の 3-5）
 */
import { expect, it } from 'vitest'
import { makePosition } from '../../test/fixtures'
import { playingGame } from '../../test/sessions'
import { parseMoveCode } from '../shogi/moveCode'
import { getLegalDropTargets, getLegalMoveTargets, isCheckmate } from '../shogi/rules'
import { playMove, type Game } from './game'

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const CYCLE = '2312 4352 1211 5251 1122 pawn*23 2223 5153 pawn*43 5343'.split(' ')

const play = (game: Game, code: string): Game => {
  const result = playMove(game, parseMoveCode(code))
  if (!result.ok) throw new Error(`${code}: ${result.reason}`)
  return result.game
}

it('唯一の逃げ方が連続王手の千日手になる歩も打てて、逃げた側の反則負けになる', () => {
  const start = playingGame(
    makePosition({
      rows: [
        EMPTY,
        EMPTY,
        '・ ・ ・ ・ ・ ^龍 ・ v王 ・',
        '・ ・ ・ ・ ・ ^王 ・ ・ ・',
        '・ ・ ・ v角 ・ ・ v飛 v角 ・',
        '・ ・ ・ ・ ・ ・ v金 ・ ・',
        EMPTY,
        EMPTY,
        EMPTY
      ],
      turn: 'gote',
      senteHand: { pawn: 1 }
    })
  )
  const moves = [...CYCLE, ...CYCLE, ...CYCLE]
  const beforeDrop = moves.slice(0, 28).reduce(play, start)
  expect(getLegalDropTargets(beforeDrop.position, 'pawn')).toContainEqual({ row: 2, col: 5 })

  // △４三歩打: 詰みではなく、▲４三同龍だけが指せる
  const dropped = play(beforeDrop, moves[28])
  expect(dropped.status).toBe('playing')
  expect(isCheckmate(dropped.position)).toBe(false)
  expect(getLegalMoveTargets(dropped.position, { row: 2, col: 4 })).toEqual([{ row: 2, col: 5 }])

  const finished = play(dropped, moves[29])
  expect(finished).toMatchObject({
    status: 'finished',
    result: { winner: 'gote', endReason: 'perpetualCheck' }
  })
})

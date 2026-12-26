import { describe, expect, it } from 'vitest'
import { chooseMove } from '../cpu/chooseMove'
import { thinkingOf } from '../cpu/levels'
import { HANDICAPS } from '../shogi/handicap'
import { encodeMove } from '../shogi/moveCode'
import { createGame, playMove, startGame, undoMove, type Game } from './game'
import { replayMoveCodes } from './replay'

/** 決まった順の値を返す乱数 */
const steady = () => 0.3

function playOut(game: Game, plies: number): Game {
  let current = game
  while (current.status === 'playing' && current.kifu.length < plies) {
    const command = chooseMove(current.position, steady, thinkingOf(2), current)
    const result = command && playMove(current, command)
    if (!result?.ok) throw new Error('指せない')
    current = result.game
  }
  return current
}

describe('駒落ちの対局', () => {
  it.each(HANDICAPS)('%s: 上手から指し、記録した指し手から同じ局面を再生できる', (handicap) => {
    const game = playOut(startGame(createGame(handicap)), 40)
    expect(game.kifu[0].move.player).toBe('gote')
    const codes = game.kifu.map(({ move }) => encodeMove(move))
    const replayed = replayMoveCodes(codes, handicap)
    expect(replayed.entries).toHaveLength(codes.length)
    expect(replayed.positions.at(-1)).toEqual(game.position)
  })

  it('最初の手の待ったで、駒を落とした配置に戻る', () => {
    const start = startGame(createGame('two'))
    expect(undoMove(playOut(start, 1))).toEqual(start)
  })
})

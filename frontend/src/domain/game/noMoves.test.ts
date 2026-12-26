import { describe, expect, it } from 'vitest'
import { makePosition, sq } from '../../test/fixtures'
import { createGame, playMove, startGame, type Game } from './game'

/** 後手は１一の玉だけ。▲３二金 で、王手ではないのに動けなくなる */
function almostStuck(goteHand = {}): Game {
  const rows = Array.from({ length: 9 }, () => '・ ・ ・ ・ ・ ・ ・ ・ ・')
  rows[0] = '・ ・ ・ ・ ・ ・ ・ ・ v王'
  rows[1] = '・ ・ ・ ・ ・ ^金 ・ ・ ・'
  rows[3] = '・ ・ ・ ・ ・ ・ ・ ^桂 ・'
  rows[8] = '・ ・ ・ ・ ^王 ・ ・ ・ ・'
  return { ...startGame(createGame()), position: makePosition({ rows, goteHand }) }
}

function playGold(game: Game): Game {
  const result = playMove(game, { kind: 'move', from: sq('42'), to: sq('32') })
  if (!result.ok) throw new Error(result.reason)
  return result.game
}

describe('指せる手がない局面', () => {
  it('王手でなくても、指せない側の負けで終わる', () => {
    const game = playGold(almostStuck())
    expect(game.kifu.at(-1)?.check).toBe(false)
    expect(game).toMatchObject({
      status: 'finished',
      result: { winner: 'sente', endReason: 'noMoves' }
    })
  })

  it('持ち駒を打てるなら、終わらない', () => {
    expect(playGold(almostStuck({ pawn: 1 })).status).toBe('playing')
  })
})

import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame } from '../../domain/game/game'
import { parseMoveCode } from '../../domain/shogi/moveCode'
import { reportWin, type CpuNotes } from './storyProof'

describe('勝ちの報告', () => {
  it('指し手と、途中でやめた手・長く考えた手を送る。待ったで消えた先の分は送らない', () => {
    let game = startGame(createGame())
    for (const code of ['7776', '3334']) {
      const played = playMove(game, parseMoveCode(code))
      if (!played.ok) throw new Error(played.reason)
      game = played.game
    }
    const notes: CpuNotes = new Map([
      [5, { stoppedAt: 9, thinksLonger: true }],
      [2, { stoppedAt: 7, thinksLonger: true }],
      [1, { stoppedAt: null, thinksLonger: false }]
    ])
    expect(reportWin(game, notes)).toEqual({
      moves: ['7776', '3334'],
      stops: [[2, 7]],
      longer: [2]
    })
  })
})

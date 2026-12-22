import { describe, expect, it, vi } from 'vitest'
import { createGame, resign, startGame } from '../domain/game/game'
import { recordFinishedGame } from './recordFinishedGame'

const now = new Date('2026-12-22T01:01:05.123Z')

describe('recordFinishedGame', () => {
  it('終局した対局の記録を、保存先に 1 件足す', () => {
    const add = vi.fn()
    recordFinishedGame(
      { records: { add }, clock: { now: () => now } },
      {
        game: resign(startGame(createGame())),
        clock: { elapsed: 5, sente: 5, gote: 0, currentThink: 0, limits: null, timedOut: null },
        startedAt: new Date('2026-12-22T01:01:00.000Z'),
        settings: {
          players: { sente: '', gote: '' },
          timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
        }
      }
    )
    expect(add).toHaveBeenCalledTimes(1)
    expect(add.mock.calls[0][0]).toMatchObject({
      id: `game_${now.getTime()}`,
      startedAt: '2026-12-22T01:01:00.000Z',
      endedAt: now.toISOString(),
      winner: 'gote',
      endReason: 'resign',
      totalMoves: 0,
      senteSeconds: 5
    })
  })
})

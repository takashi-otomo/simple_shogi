import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame } from '../../src/domain/game/game'
import { chooseReply } from './think'

const game = startGame(createGame())

describe('1 手を考える', () => {
  it('指せる手を返す', () => {
    const choice = chooseReply({ game, level: 1, limit: null }, () => 0.5)
    expect(choice).not.toBe('resign')
    if (!choice || choice === 'resign') return
    expect(playMove(game, choice).ok).toBe(true)
  })

  it('止められたら、段階 10 でもすぐに手を返す', () => {
    const started = performance.now()
    expect(
      chooseReply(
        { game, level: 10, limit: null },
        () => 0.5,
        () => true
      )
    ).not.toBeNull()
    expect(performance.now() - started).toBeLessThan(1000)
  })
})

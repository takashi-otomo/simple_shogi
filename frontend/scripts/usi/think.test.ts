import { describe, expect, it } from 'vitest'
import { createGame, createGameFrom, playMove, startGame } from '../../src/domain/game/game'
import { parseSfen } from '../cpu/sfen'
import { toUsiMove } from '../cpu/usi'
import { chooseReply } from './think'

const game = startGame(createGame())

describe('1 手を考える', () => {
  it('指せる手を返す', () => {
    const { choice } = chooseReply({ game, level: 1, style: null, limit: null }, () => 0.5)
    expect(choice).not.toBe('resign')
    if (!choice || choice === 'resign') return
    expect(playMove(game, choice).ok).toBe(true)
  })

  it('止められたら、段階 10 でもすぐに手を返す', () => {
    const started = performance.now()
    expect(
      chooseReply(
        { game, level: 10, style: null, limit: null },
        () => 0.5,
        () => true
      ).choice
    ).not.toBeNull()
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('選んだ手の読みを返す', () => {
    const { choice, reading } = chooseReply({ game, level: 8, style: null, limit: null }, () => 0.5)
    expect(reading).toMatchObject({ depth: 2, line: [choice] })
    expect(reading!.nodes).toBeGreaterThan(30)
    expect(Math.abs(reading!.score)).toBeLessThan(1000)
  })

  it('詰みを見つけたら、詰むまでの手順と手数を返す', () => {
    const mate = createGameFrom(parseSfen('4k4/9/4P4/9/9/9/9/9/4K4 b G 1'))
    const { choice, reading } = chooseReply(
      { game: mate, level: 8, style: null, limit: null },
      () => 0.5
    )
    if (!choice || choice === 'resign') throw new Error('手を返さなかった')
    expect(toUsiMove(choice)).toBe('G*5b')
    expect(reading).toMatchObject({ score: 999_999, line: [choice] })
  })

  it('戦法のクセを付けると、その戦法の手を指す', () => {
    const { choice } = chooseReply({ game, level: 8, style: 'shikenbisha', limit: null }, () => 0.5)
    if (!choice || choice === 'resign') throw new Error('手を返さなかった')
    expect(toUsiMove(choice)).toBe('7g7f')
  })
})

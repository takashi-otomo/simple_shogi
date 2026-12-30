import { describe, expect, it } from 'vitest'
import { cpuRequestOf, thinkOver } from '../../application/cpuThinking'
import { createGame, playMove, startGame, type Game } from '../game/game'
import { encodeMove } from '../shogi/moveCode'
import type { CpuLevel } from './levels'
import { CPU_VERSION } from './version'

/** 両方を同じレベルにして、決まった SEED で数手指す */
function play(level: CpuLevel, plies: number): string {
  let game: Game = startGame(createGame())
  while (game.kifu.length < plies) {
    const seat = { level, style: null }
    const { choice } = thinkOver(cpuRequestOf(game, seat, { thinksLonger: false }, 'version'))
    if (!choice || choice === 'resign') break
    const played = playMove(game, choice)
    if (!played.ok) throw new Error(played.reason)
    game = played.game
  }
  return game.kifu.map(({ move }) => encodeMove(move)).join(' ')
}

describe('CPU の考え方の版', () => {
  // 違う手になったら、CPU_VERSION を 1 つ上げてから、この記録を取り直す（vitest -u）
  it.each<[CpuLevel, number]>([
    [1, 24],
    [6, 16],
    [10, 4],
    [16, 6]
  ])(
    'レベル %i は、同じ SEED で同じ手を指す',
    (level, plies) => {
      expect(`${CPU_VERSION}: ${play(level, plies)}`).toMatchSnapshot()
    },
    30_000
  )

  it('読む手を減らす表は、端末の計算のわずかな違いで変わらない', () => {
    for (let depth = 1; depth < 64; depth += 1) {
      for (let index = 1; index < 64; index += 1) {
        const value = 0.6 + (Math.log(depth) * Math.log(index)) / 2
        expect(Math.abs(value - Math.round(value))).toBeGreaterThan(1e-9)
      }
    }
  })
})

import { describe, expect, it } from 'vitest'
import { createGame, playMove, startGame, undoMove, type Game } from '../domain/game/game'
import { parseMoveCode } from '../domain/shogi/moveCode'
import { soundForChange } from './soundForChange'

const started = () => startGame(createGame())
const play = (game: Game, ...codes: string[]) =>
  codes.reduce((current, code) => {
    const result = playMove(current, parseMoveCode(code))
    if (!result.ok) throw new Error(result.reason)
    return result.game
  }, game)

describe('soundForChange', () => {
  it('指したら駒音', () => {
    expect(soundForChange(started(), play(started(), '7776'))).toBe('move')
  })

  it('王手をかけたら王手の音', () => {
    const before = play(started(), '7776', '3334', '8822+', '3122')
    expect(soundForChange(before, play(before, 'bishop*33'))).toBe('check')
  })

  it('待った・開始・やり直し・変化なしでは鳴らさない', () => {
    const played = play(started(), '7776')
    expect(soundForChange(played, undoMove(played))).toBeNull()
    expect(soundForChange(createGame(), started())).toBeNull()
    expect(soundForChange(played, createGame())).toBeNull()
    expect(soundForChange(played, played)).toBeNull()
  })
})

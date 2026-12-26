import { describe, expect, it } from 'vitest'
import { listLegalMoves } from '../../src/domain/cpu/legalMoves'
import { createGame, playMove, startGame } from '../../src/domain/game/game'
import { parseMoveCode } from '../../src/domain/shogi/moveCode'
import { seededRandom } from './match'
import { parseUsiMove, toUsiMove, usiPosition } from './usi'

const play = (...codes: string[]) =>
  codes.reduce((game, code) => {
    const result = playMove(game, parseMoveCode(code))
    if (!result.ok) throw new Error(code)
    return result.game
  }, startGame(createGame()))

describe('USI の指し手', () => {
  it('動かす手・成る手・打つ手を書き出す', () => {
    const { kifu } = play('7776', '3334', '8822+', '3122', 'bishop*55')
    expect(kifu.map(({ move }) => toUsiMove(move))).toEqual([
      '7g7f',
      '3c3d',
      '8h2b+',
      '3a2b',
      'B*5e'
    ])
  })

  it('読んだ手は、画面と同じ指定になる', () => {
    expect(parseUsiMove('7g7f')).toEqual({ ...parseMoveCode('7776'), promote: false })
    expect(parseUsiMove('8h2b+')).toEqual(parseMoveCode('8822+'))
    expect(parseUsiMove('B*5e')).toEqual(parseMoveCode('bishop*55'))
  })

  it.each(['resign', '', '7g7', 'K*5e', '0a1b', '7g7f='])('手でない文字は読まない: %s', (text) => {
    expect(parseUsiMove(text)).toBeNull()
  })

  it('開始からの手順で局面を渡す', () => {
    expect(usiPosition(startGame(createGame()))).toBe('position startpos')
    expect(usiPosition(play('7776', '3334'))).toBe('position startpos moves 7g7f 3c3d')
  })

  it('無作為に指した対局の全部の手を、書き出して読み直しても同じ局面になる', () => {
    const random = seededRandom(7)
    let game = startGame(createGame())
    let copy = game
    while (game.status === 'playing' && game.kifu.length < 120) {
      const moves = listLegalMoves(game.position)
      const next = playMove(game, moves[Math.floor(random() * moves.length)])
      if (!next.ok) throw new Error('指せない手')
      game = next.game
      const read = parseUsiMove(toUsiMove(game.kifu[game.kifu.length - 1].move))
      const copied = read && playMove(copy, read)
      if (!copied?.ok) throw new Error('読み直した手が指せない')
      copy = copied.game
      expect(copy.position).toEqual(game.position)
    }
    // 動かす手・成る手・打つ手のどれも通っている
    const written = game.kifu.map(({ move }) => toUsiMove(move)).join(' ')
    expect(written).toMatch(/\+/)
    expect(written).toMatch(/\*/)
  })
})

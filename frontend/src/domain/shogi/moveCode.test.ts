import { describe, expect, it } from 'vitest'
import {
  createGameSession,
  gameSessionReducer,
  type GameSession,
  type GameSessionAction
} from '../../application/gameSession'
import { encodeMove, parseMoveCode } from './moveCode'
import type { Square } from './types'

const sq = (code: string): Square => ({ row: Number(code[1]) - 1, col: 9 - Number(code[0]) })

/** 画面と同じ操作（gameSessionReducer）で指した対局 */
function playByActions(actions: GameSessionAction[]): GameSession {
  return actions.reduce(
    gameSessionReducer,
    gameSessionReducer(createGameSession(), { type: 'START' })
  )
}

const move = (from: string, to: string, promote?: boolean): GameSessionAction[] => [
  { type: 'SELECT_SQUARE', square: sq(from) },
  { type: 'SELECT_SQUARE', square: sq(to) },
  ...(promote === undefined ? [] : [{ type: 'CHOOSE_PROMOTION', promote } as GameSessionAction])
]

describe('encodeMove', () => {
  it('移動は 移動元と移動先の 4 桁', () => {
    const session = playByActions(move('77', '76'))
    expect(encodeMove(session.game.kifu[0].move)).toBe('7776')
  })

  it('成りを選べる手は、成るなら +、成らないなら = を付ける', () => {
    const promoted = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true)
    ])
    expect(encodeMove(promoted.game.kifu[2].move)).toBe('8822+')
    const kept = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', false)
    ])
    expect(encodeMove(kept.game.kifu[2].move)).toBe('8822=')
  })

  it('駒打ちは 駒の種類*マス', () => {
    const session = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true),
      ...move('31', '22'),
      { type: 'SELECT_HAND', pieceType: 'bishop' },
      { type: 'SELECT_SQUARE', square: sq('55') }
    ])
    expect(encodeMove(session.game.kifu[4].move)).toBe('bishop*55')
  })
})

describe('parseMoveCode', () => {
  it.each([
    ['7776', { kind: 'move', from: sq('77'), to: sq('76') }],
    ['8822+', { kind: 'move', from: sq('88'), to: sq('22'), promote: true }],
    ['8822=', { kind: 'move', from: sq('88'), to: sq('22'), promote: false }],
    ['bishop*55', { kind: 'drop', pieceType: 'bishop', to: sq('55') }]
  ])('%s を読む', (code, command) => {
    expect(parseMoveCode(code)).toEqual(command)
  })

  it.each(['', '77', '7776x', '0076', 'bishop*', 'bishop*05', 'king*55', 'BISHOP*55'])(
    '形式が正しくなければエラー（%s）',
    (code) => {
      expect(() => parseMoveCode(code)).toThrow()
    }
  )
})

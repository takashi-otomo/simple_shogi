import { describe, expect, it } from 'vitest'
import { createInitialGameState, gameReducer } from './game'
import { applyMoveCode, encodeMove, replayMoveCodes } from './moveCode'
import { createInitialPosition } from './board'
import type { GameAction, GameState, Square } from './types'

const sq = (code: string): Square => ({ row: Number(code[1]) - 1, col: 9 - Number(code[0]) })

/** 画面と同じ操作（gameReducer）で指した対局 */
function playByActions(actions: GameAction[]): GameState {
  return actions.reduce(gameReducer, gameReducer(createInitialGameState(), { type: 'START' }))
}
const move = (from: string, to: string, promote?: boolean): GameAction[] => [
  { type: 'SELECT_SQUARE', square: sq(from) },
  { type: 'SELECT_SQUARE', square: sq(to) },
  ...(promote === undefined ? [] : [{ type: 'CHOOSE_PROMOTION', promote } as GameAction])
]

describe('encodeMove', () => {
  it('移動は 移動元と移動先の 4 桁', () => {
    const game = playByActions(move('77', '76'))
    expect(encodeMove(game.kifu[0].move)).toBe('7776')
  })

  it('成りを選べる手は、成るなら +、成らないなら = を付ける', () => {
    const promoted = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true)
    ])
    expect(encodeMove(promoted.kifu[2].move)).toBe('8822+')
    const kept = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', false)
    ])
    expect(encodeMove(kept.kifu[2].move)).toBe('8822=')
  })

  it('駒打ちは 駒の種類*マス', () => {
    const game = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true),
      ...move('31', '22'),
      { type: 'SELECT_HAND', pieceType: 'bishop' },
      { type: 'SELECT_SQUARE', square: sq('55') }
    ])
    expect(encodeMove(game.kifu[4].move)).toBe('bishop*55')
  })
})

describe('applyMoveCode', () => {
  it('指した後の局面と、指し手を返す', () => {
    const { position, move: m } = applyMoveCode(createInitialPosition(), '7776')
    expect(position.turn).toBe('gote')
    expect(position.board[5][2]).toEqual({ type: 'pawn', owner: 'sente', promoted: false })
    expect(m).toMatchObject({ kind: 'move', from: sq('77'), to: sq('76'), promote: false })
  })

  it.each(['', '77', '7776x', '0076', 'bishop*', 'king*55', '7775'])(
    '形式が正しくない・指せない手はエラー（%s）',
    (code) => {
      expect(() => applyMoveCode(createInitialPosition(), code)).toThrow()
    }
  )

  it('行き所のない段へ動く手は、+ が無くても成る', () => {
    const codes = [
      '2726',
      '9394',
      '2625',
      '9495',
      '2524',
      '6364',
      '2423=',
      '1314',
      '2322=',
      '7374',
      '2221'
    ]
    const { positions } = replayMoveCodes(codes)
    const last = positions.at(-1)!
    expect(last.board[0][7]).toEqual({ type: 'pawn', owner: 'sente', promoted: true })
  })
})

describe('replayMoveCodes', () => {
  it('画面で指した対局を、指し手の列から同じ局面・同じ棋譜に戻せる', () => {
    const game = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true),
      ...move('31', '22'),
      { type: 'SELECT_HAND', pieceType: 'bishop' },
      { type: 'SELECT_SQUARE', square: sq('45') }
    ])
    const codes = game.kifu.map((e) => encodeMove(e.move))
    const { positions, entries } = replayMoveCodes(codes)
    expect(positions).toHaveLength(codes.length + 1)
    expect(positions[0]).toEqual(createInitialPosition())
    expect(positions.at(-1)).toEqual(game.position)
    expect(entries.map((e) => e.notation)).toEqual(game.kifu.map((e) => e.notation))
    expect(entries.map((e) => e.check)).toEqual(game.kifu.map((e) => e.check))
  })
})

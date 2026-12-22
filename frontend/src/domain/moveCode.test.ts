import { describe, expect, it } from 'vitest'
import {
  createGameSession,
  gameSessionReducer,
  type GameSession,
  type GameSessionAction
} from '../application/gameSession'
import { TACTIC_MOVES } from '../guide/tactics/sequences'
import { encodeMove, parseMoveCode, replayMoveCodes } from './moveCode'
import { createInitialPosition } from './board'
import { createGame, playMove, startGame } from './game/game'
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

describe('replayMoveCodes の 1 手', () => {
  it('指した後の局面と、指し手を返す', () => {
    const { positions, entries } = replayMoveCodes(['7776'])
    const position = positions[1]
    expect(position.turn).toBe('gote')
    expect(position.board[5][2]).toEqual({ type: 'pawn', owner: 'sente', promoted: false })
    expect(entries[0].move).toMatchObject({
      kind: 'move',
      from: sq('77'),
      to: sq('76'),
      promote: false
    })
  })

  it.each(['', '77', '7776x', '0076', 'bishop*', 'king*55', '7775', 'bishop*55'])(
    '形式が正しくない・指せない手はエラー（%s）',
    (code) => {
      expect(() => replayMoveCodes([code])).toThrow()
    }
  )

  it('成りを選べる手に記号がない記録は、成らない手として読む', () => {
    const { entries } = replayMoveCodes(['7776', '3334', '8822'])
    expect(entries[2].notation).toBe('▲２二角不成')
  })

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
    const session = playByActions([
      ...move('77', '76'),
      ...move('33', '34'),
      ...move('88', '22', true),
      ...move('31', '22'),
      { type: 'SELECT_HAND', pieceType: 'bishop' },
      { type: 'SELECT_SQUARE', square: sq('45') }
    ])
    const codes = session.game.kifu.map((e) => encodeMove(e.move))
    const { positions, entries } = replayMoveCodes(codes)
    expect(positions).toHaveLength(codes.length + 1)
    expect(positions[0]).toEqual(createInitialPosition())
    expect(positions.at(-1)).toEqual(session.game.position)
    expect(entries.map((e) => e.notation)).toEqual(session.game.kifu.map((e) => e.notation))
    expect(entries.map((e) => e.check)).toEqual(session.game.kifu.map((e) => e.check))
  })
})

describe('対局と再生の一致', () => {
  /** 強制成り・不成を含む手順 */
  const FORCED = '2726 9394 2625 9495 2524 6364 2423= 1314 2322= 7374 2221'.split(' ')

  it.each([
    ...Object.entries(TACTIC_MOVES),
    ['強制成りと不成', FORCED],
    ['駒打ち', ['7776', '3334', '8822+', '3122', 'bishop*45']]
  ] as [string, readonly string[]][])('%s: 棋譜も局面も同じになる', (_name, codes) => {
    let game = startGame(createGame())
    for (const code of codes) {
      const result = playMove(game, parseMoveCode(code))
      if (!result.ok) throw new Error(`${code}: ${result.reason}`)
      game = result.game
    }
    const { positions, entries } = replayMoveCodes(codes)
    expect(entries).toEqual(game.kifu)
    expect(positions.at(-1)).toEqual(game.position)
  })
})

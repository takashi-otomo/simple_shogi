import { describe, expect, it } from 'vitest'
import { makePosition, sq } from '../../test/fixtures'
import { playingGame } from '../../test/sessions'
import { cloneBoard } from '../shogi/board'
import { parseMoveCode } from '../shogi/moveCode'
import { positionKey } from '../shogi/repetition'
import type { MoveCommand } from '../shogi/moveCommand'
import {
  canUndoMove,
  createGame,
  playMove,
  resign,
  startGame,
  timeout,
  undoMove,
  type Game,
  type GameProgress,
  type GameResult
} from './game'

const started = (): Game => startGame(createGame())

/** 指し手の文字列を順に指す。指せなければ例外にする */
function play(game: Game, ...codes: string[]): Game {
  return codes.reduce((current, code) => {
    const result = playMove(current, parseMoveCode(code))
    if (!result.ok) throw new Error(`${code}: ${result.reason}`)
    return result.game
  }, game)
}

const EMPTY = '・ ・ ・ ・ ・ ・ ・ ・ ・'
const rows = (first: string, third: string = EMPTY) => [
  first,
  EMPTY,
  third,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  EMPTY,
  '・ ・ ・ ・ ^王 ・ ・ ・ ・'
]
const V_KING = '・ ・ ・ ・ v王 ・ ・ ・ ・'
/** ５二に金を打てば詰む局面 */
const mateInOne = () =>
  playingGame(
    makePosition({ rows: rows(V_KING, '・ ・ ・ ・ ^歩 ・ ・ ・ ・'), senteHand: { gold: 1 } })
  )
const ROOK_CYCLE = ['2848', '8262', '4828', '6282']

describe('startGame', () => {
  it('対局前なら対局中にし、それ以外は変えない', () => {
    expect(started()).toEqual({ ...createGame(), status: 'playing' })
    const playing = play(started(), '7776')
    expect(startGame(playing)).toBe(playing)
    const finished = resign(playing)
    expect(startGame(finished)).toBe(finished)
  })
})

describe('playMove', () => {
  it('合法手を指すと、局面・手番・棋譜・局面の履歴が進む', () => {
    const result = playMove(started(), { kind: 'move', from: sq('77'), to: sq('76') })
    if (!result.ok) throw new Error(result.reason)
    expect(result.game.status).toBe('playing')
    expect(result.game.position.turn).toBe('gote')
    expect(result.game.kifu).toEqual([result.entry])
    expect(result.entry.notation).toBe('▲７六歩')
    expect(result.game.positionHistory).toEqual([
      positionKey(started().position),
      positionKey(result.game.position)
    ])
  })

  it.each<[string, MoveCommand]>([
    ['動けないマス', { kind: 'move', from: sq('77'), to: sq('75') }],
    ['相手の駒', { kind: 'move', from: sq('33'), to: sq('34') }],
    ['駒のないマス', { kind: 'move', from: sq('55'), to: sq('54') }],
    ['持っていない駒', { kind: 'drop', pieceType: 'gold', to: sq('55') }]
  ])('違法手（%s）は illegal を返し、対局は変わらない', (_label, command) => {
    const game = started()
    const before = structuredClone(game)
    expect(playMove(game, command)).toEqual({ ok: false, reason: 'illegal' })
    expect(game).toEqual(before)
  })

  it.each([
    ['対局前', createGame],
    ['終局後', () => resign(started())]
  ] as const)('%sは notPlaying を返す', (_label, make) => {
    const command = parseMoveCode('7776')
    expect(playMove(make(), command)).toEqual({ ok: false, reason: 'notPlaying' })
  })

  it('成りを選べる手は、指定がなければ promotionChoiceRequired を返す', () => {
    const game = play(started(), '7776', '3334')
    expect(playMove(game, parseMoveCode('8822'))).toEqual({
      ok: false,
      reason: 'promotionChoiceRequired'
    })
    expect(play(game, '8822+').kifu.at(-1)?.notation).toBe('▲２二角成')
    expect(play(game, '8822=').kifu.at(-1)?.notation).toBe('▲２二角不成')
  })

  it.each([undefined, true, false])(
    '行き所のない駒は、指定（%s）に関わらず自動で成る',
    (promote) => {
      const pawn = { type: 'pawn', owner: 'sente', promoted: false } as const
      const base = makePosition({ rows: rows('・ ・ ・ ・ ・ ・ v王 ・ ・') })
      const board = cloneBoard(base.board)
      board[1][0] = pawn
      const position = { ...base, board }
      const result = playMove(playingGame(position), {
        kind: 'move',
        from: sq('92'),
        to: sq('91'),
        promote
      })
      expect(result).toMatchObject({ ok: true, entry: { forcedPromotion: true } })
      if (result.ok) expect(result.game.position.board[0][0]).toEqual({ ...pawn, promoted: true })
    }
  )

  it('持ち駒を打てる', () => {
    const game = play(started(), '7776', '3334', '8822+', '3122', 'bishop*55')
    expect(game.kifu.at(-1)?.notation).toBe('▲５五角打')
    expect(game.position.hands.sente.bishop).toBe(0)
  })

  it('詰ませると、指した側の勝ちで終局する', () => {
    expect(play(mateInOne(), 'gold*52')).toMatchObject({
      status: 'finished',
      inCheck: true,
      result: { winner: 'sente', endReason: 'checkmate' }
    })
  })

  it('同じ局面が 4 回現れると、引き分けで終局する', () => {
    const cycles = [...ROOK_CYCLE, ...ROOK_CYCLE, ...ROOK_CYCLE]
    expect(play(started(), ...cycles.slice(0, -1)).status).toBe('playing')
    expect(play(started(), ...cycles)).toMatchObject({
      status: 'finished',
      result: { winner: null, endReason: 'repetition' }
    })
  })
})

describe('undoMove', () => {
  it('直前の 1 手を取り消す', () => {
    const game = play(started(), '7776')
    expect(canUndoMove(game)).toBe(true)
    expect(undoMove(game)).toEqual(started())
  })

  it.each([
    ['対局前', createGame],
    ['0 手', started],
    ['終局後', () => resign(play(started(), '7776'))]
  ] as const)('%sは何も変えない', (_label, make) => {
    const game = make()
    expect(canUndoMove(game)).toBe(false)
    expect(undoMove(game)).toBe(game)
  })
})

describe('resign と timeout', () => {
  it('投了は手番の側の負け', () => {
    expect(resign(started())).toMatchObject({ result: { winner: 'gote', endReason: 'resign' } })
    expect(resign(play(started(), '7776'))).toMatchObject({ result: { winner: 'sente' } })
  })

  it('時間切れは、手番の側が時間を使い切ったときだけ負けになる', () => {
    expect(timeout(started(), 'sente')).toMatchObject({
      status: 'finished',
      result: { winner: 'gote', endReason: 'timeout' }
    })
    const game = started()
    expect(timeout(game, 'gote')).toBe(game)
  })

  it.each([
    ['対局前', createGame],
    ['終局後', () => play(mateInOne(), 'gold*52')]
  ] as const)('%sは何も変えない', (_label, make) => {
    const game = make()
    expect(resign(game)).toBe(game)
    expect(timeout(game, 'sente')).toBe(game)
    expect(timeout(game, 'gote')).toBe(game)
  })
})

describe('不正な組み合わせは型で書けない', () => {
  it('型チェック（tsc）で確かめる', () => {
    // @ts-expect-error 対局中は結果を持てない
    const playingWithResult: GameProgress = { status: 'playing', result: { winner: 'sente' } }
    // @ts-expect-error 終局したら結果が必要
    const finishedWithoutResult: GameProgress = { status: 'finished' }
    // @ts-expect-error 詰みには勝者が必要
    const matedWithoutWinner: GameResult = { endReason: 'checkmate', winner: null }
    // @ts-expect-error 千日手の引き分けに勝者はいない
    const drawWithWinner: GameResult = { endReason: 'repetition', winner: 'sente' }
    expect([
      playingWithResult,
      finishedWithoutResult,
      matedWithoutWinner,
      drawWithWinner
    ]).toHaveLength(4)
  })
})

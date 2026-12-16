import { describe, expect, it } from 'vitest'
import { createInitialGameState, gameReducer } from '../../domain/game'
import type { GameAction, GameState, HandPieceType, Square } from '../../domain/types'
import { TACTIC_MOVES, type TacticId } from './sequences'

/** 符号の筋と段（例: '76' = ７六）をマスにする */
function square(code: string): Square {
  return { row: Number(code[1]) - 1, col: 9 - Number(code[0]) }
}

/** scenarios.ts の play と同じ手順で、1 手を指す。指せなければ例外にする */
function play(state: GameState, code: string): GameState {
  const drop = code.split('*')
  const actions: GameAction[] =
    drop.length === 2
      ? [
          { type: 'SELECT_HAND', pieceType: drop[0] as HandPieceType },
          { type: 'SELECT_SQUARE', square: square(drop[1]) }
        ]
      : [
          { type: 'SELECT_SQUARE', square: square(code.slice(0, 2)) },
          { type: 'SELECT_SQUARE', square: square(code.slice(2, 4)) }
        ]
  if (drop.length !== 2 && code.length === 5) {
    actions.push({ type: 'CHOOSE_PROMOTION', promote: code[4] === '+' })
  }
  const next = actions.reduce(gameReducer, state)
  if (next.kifu.length !== state.kifu.length + 1 || next.pendingPromotion) {
    throw new Error(`${state.kifu.length + 1} 手目が指せません: ${code}`)
  }
  return next
}

function replay(codes: readonly string[]): GameState {
  return codes.reduce(play, gameReducer(createInitialGameState(), { type: 'START' }))
}

/** docs/guide-tactics/<id>.md の最後の場面の手数。列はこれ以上の長さが必要 */
const LAST_SCENE_PLY: Record<TacticId, number> = {
  bougin: 21,
  yagura: 26,
  kakugawari: 20,
  aigakari: 16,
  yokofudori: 20,
  shikenbisha: 24,
  sangenbisha: 23,
  'gokigen-nakabisha': 22,
  mukaibisha: 23,
  'ibisha-anaguma': 19,
  gangi: 23,
  hayakurigin: 16,
  migishikenbisha: 18,
  'funagakoi-kyusen': 21,
  'hidari-mino': 25,
  'fujii-system': 19,
  'kakukoukan-shikenbisha': 21,
  'shikenbisha-anaguma': 23,
  aifuribisha: 19,
  onigoroshi: 12
}

describe('TACTIC_MOVES', () => {
  const ids = Object.keys(TACTIC_MOVES) as TacticId[]

  it('棒銀の最初の 7 手は試作で使うので変えない', () => {
    expect(TACTIC_MOVES.bougin.slice(0, 7)).toEqual([
      '2726',
      '8384',
      '2625',
      '8485',
      '3938',
      '4132',
      '3827'
    ])
  })

  it('棒銀は出典の共通の形（#72）: ▲１五銀から▲２四歩、△同歩▲同銀△同銀▲同飛で銀交換し、△２三歩▲２八飛で終わる', () => {
    expect(TACTIC_MOVES.bougin.slice(7)).toEqual([
      '3334', // △３四歩
      '2726', // ▲２六銀
      '3142', // △４二銀
      '6978', // ▲７八金（角の頭を守る）
      '4233', // △３三銀（２筋を守る）
      '2615', // ▲１五銀
      '1314', // △１四歩
      '2524', // ▲２四歩（仕掛け）
      '2324', // △同歩
      '1524', // ▲同銀
      '3324', // △同銀
      '2824', // ▲同飛（銀交換）
      'pawn*23', // △２三歩
      '2428' // ▲２八飛
    ])
  })

  it.each(ids)('%s: 最後の場面の手数以上の長さがある', (id) => {
    expect(TACTIC_MOVES[id].length).toBeGreaterThanOrEqual(LAST_SCENE_PLY[id])
  })

  it.each(ids)('%s: 1 手ずつ指せて、最後まで対局が終わらない', (id) => {
    const codes = TACTIC_MOVES[id]
    let state = gameReducer(createInitialGameState(), { type: 'START' })
    codes.forEach((code, i) => {
      state = play(state, code)
      expect(state.status, `${i + 1} 手目 ${code}`).toBe('playing')
    })
    expect(state.kifu).toHaveLength(codes.length)
    expect(state.winner).toBeNull()
  })

  it.each(ids)('%s: 成れる手には成る・成らないを書いてある', (id) => {
    // 成りの確認が出る手は、符号に '+' か '=' が無いと replay が失敗する
    expect(() => replay(TACTIC_MOVES[id])).not.toThrow()
  })
})

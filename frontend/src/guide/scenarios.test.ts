import { analyzePosition } from '../domain/cpu/analysis'
import { replayMoveCodes } from '../domain/game/replay'
import { describe, expect, it } from 'vitest'
import { pieceAt } from '../domain/shogi/board'
import {
  buildScenario,
  parseTacticScenario,
  SCENARIOS,
  tacticGame,
  TIMED_SETTINGS
} from './scenarios'
import { TACTIC_MOVES } from './tactics/sequences'

const session = (name: keyof typeof SCENARIOS) => SCENARIOS[name]().session
const game = (name: keyof typeof SCENARIOS) => session(name).game
const notations = (name: keyof typeof SCENARIOS) => game(name).kifu.map((k) => k.notation)

describe('SCENARIOS', () => {
  it('start: 対局前', () => {
    expect(game('start')).toMatchObject({ status: 'idle', kifu: [] })
  })

  it.each(['playing', 'resign-confirm'] as const)('%s: ▲７六歩 △３四歩 の後の先手番', (name) => {
    expect(notations(name)).toEqual(['▲７六歩', '△３四歩'])
    expect(session(name)).toMatchObject({ game: { status: 'playing' }, selection: null })
    expect(game(name).position.turn).toBe('sente')
  })

  it('select-piece: ８八の角を選択し、２二の角を取れる', () => {
    const state = session('select-piece')
    expect(state.selection).toEqual({ kind: 'square', square: { row: 7, col: 1 } })
    expect(state.legalTargets).toContainEqual({ row: 1, col: 7 })
  })

  it('drop-ready: 先手の駒台に角があり、まだ何も選んでいない', () => {
    const state = session('drop-ready')
    expect(state.game.position.turn).toBe('sente')
    expect(state.game.position.hands.sente.bishop).toBe(1)
    expect(state.selection).toBeNull()
    expect(state.legalTargets).toEqual([])
  })

  it('drop: 先手が持ち駒の角を選択している', () => {
    const state = session('drop')
    expect(state.game.position.turn).toBe('sente')
    expect(state.game.position.hands.sente.bishop).toBe(1)
    expect(state.selection).toEqual({ kind: 'hand', pieceType: 'bishop' })
    expect(state.legalTargets).toContainEqual({ row: 4, col: 4 })
  })

  it('check: 手番の先手が王手されている', () => {
    const state = game('check')
    expect(state).toMatchObject({ status: 'playing', inCheck: true })
    expect(state.position.turn).toBe('sente')
    expect(notations('check').at(-1)).toBe('△９五角打')
  })

  it('promotion: ２二への移動で成りの確認を待っている', () => {
    expect(session('promotion').pendingPromotion).toEqual({
      from: { row: 7, col: 1 },
      to: { row: 1, col: 7 }
    })
  })

  it('forced-promotion: 歩が一段目で自動で成り、通知が出ている', () => {
    const state = session('forced-promotion')
    expect(state.notice).toMatchObject({ kind: 'forcedPromotion', pieceType: 'pawn' })
    expect(pieceAt(state.game.position.board, { row: 0, col: 7 })).toEqual({
      type: 'pawn',
      owner: 'sente',
      promoted: true
    })
  })

  it('checkmate: 先手が詰ませて終局している', () => {
    expect(game('checkmate')).toMatchObject({
      status: 'finished',
      result: { winner: 'sente', endReason: 'checkmate' },
      inCheck: true
    })
    expect(notations('checkmate').at(-1)).toBe('▲５三銀打')
  })

  it('repetition: 千日手で引き分けになっている', () => {
    expect(game('repetition').kifu).toHaveLength(12)
    expect(game('repetition')).toMatchObject({
      status: 'finished',
      result: { winner: null, endReason: 'repetition' }
    })
  })

  it('history: 引き分けと連続王手の千日手を含む 12 件の固定の記録', () => {
    const { session: state, history } = SCENARIOS.history()
    expect(state.game.status).toBe('playing')
    expect(history).toHaveLength(12)
    expect(new Set(history.map((r) => r.id)).size).toBe(12)
    expect(history.filter((r) => r.endReason === 'repetition')).toMatchObject([{ winner: null }])
    expect(history.filter((r) => r.endReason === 'perpetualCheck')).toHaveLength(1)
    for (const r of history) expect(r.senteSeconds + r.goteSeconds).toBe(r.elapsedSeconds)
    expect(SCENARIOS.history().history).toEqual(history)
  })

  it('history 以外は対局履歴が空', () => {
    for (const [name, create] of Object.entries(SCENARIOS)) {
      if (name !== 'history') expect(create().history).toEqual([])
    }
  })
})

describe('戦法の局面（tactic:<id>:<ply>）', () => {
  it('棒銀の 7 手目まで指した局面で、２七に先手の銀がいる', () => {
    const { session, history } = buildScenario('tactic:bougin:7')
    const { game } = session
    expect(game.kifu).toHaveLength(7)
    expect(session).toMatchObject({ game: { status: 'playing' }, selection: null })
    expect(pieceAt(game.position.board, { row: 6, col: 7 })).toMatchObject({
      type: 'silver',
      owner: 'sente'
    })
    expect(history).toEqual([])
  })

  it('手数が少なければ、そこまでの局面になる（後手番もある）', () => {
    const { game } = buildScenario('tactic:bougin:3').session
    expect(game.kifu.map((k) => k.notation)).toEqual(['▲２六歩', '△８四歩', '▲２五歩'])
    expect(game.position.turn).toBe('gote')
  })

  it('列の長さを超える、負、整数でない手数はエラー（0 手目は初期配置）', () => {
    expect(() => buildScenario(`tactic:bougin:${TACTIC_MOVES.bougin.length + 1}`)).toThrow()
    expect(() => tacticGame(TACTIC_MOVES.bougin, -1)).toThrow()
    expect(() => buildScenario('tactic:bougin:0')).not.toThrow()
    expect(() => buildScenario('tactic:bougin:1.5')).toThrow()
    expect(() => buildScenario(`tactic:yagura:${TACTIC_MOVES.yagura.length + 1}`)).toThrow()
  })

  it('指せない手が列にあればエラー', () => {
    expect(() => tacticGame(['2726', '2726'], 2)).toThrow('指せない手です')
  })

  it('parseTacticScenario は戦法の名前だけを受け付ける', () => {
    expect(parseTacticScenario('tactic:bougin:7')).toEqual({ id: 'bougin', ply: 7 })
    for (const name of [
      'tactic:bougin',
      'tactic:bougin:x',
      'tactic:nothing:1',
      'tactic:toString:1',
      'check'
    ]) {
      expect(parseTacticScenario(name)).toBeNull()
    }
  })
})

describe('設定を持つシナリオ', () => {
  it('start-settings は対局前で、名前・持ち時間・秒読みのある設定を持つ', () => {
    const { session, settings } = SCENARIOS['start-settings']()
    expect(session.game.status).toBe('idle')
    expect(settings).toEqual(TIMED_SETTINGS)
  })

  it('timed は対局中で、同じ設定を持つ。ほかのシナリオは設定を持たない', () => {
    expect(SCENARIOS.timed().session.game.status).toBe('playing')
    expect(SCENARIOS.timed().settings?.timeControl).toEqual({
      mainSeconds: 600,
      byoyomiSeconds: 30,
      considerationCount: 10
    })
    expect(SCENARIOS.playing().settings).toBeUndefined()
  })
})

it('履歴の見本の形勢は、いまの計算の結果と同じ', () => {
  const [latest] = SCENARIOS.history().history
  const { positions } = replayMoveCodes(latest.moves!)
  expect(latest.analysis?.evaluations).toEqual(positions.map(analyzePosition))
})

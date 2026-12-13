import { describe, expect, it } from 'vitest'
import { pieceAt } from '../domain/board'
import { SCENARIOS } from './scenarios'

const game = (name: keyof typeof SCENARIOS) => SCENARIOS[name]().game
const notations = (name: keyof typeof SCENARIOS) => game(name).kifu.map((k) => k.notation)

describe('SCENARIOS', () => {
  it('start: 対局前', () => {
    expect(game('start')).toMatchObject({ status: 'idle', kifu: [] })
  })

  it.each(['playing', 'resign-confirm'] as const)('%s: ▲７六歩 △３四歩 の後の先手番', (name) => {
    expect(notations(name)).toEqual(['▲７六歩', '△３四歩'])
    expect(game(name)).toMatchObject({ status: 'playing', selection: null })
    expect(game(name).position.turn).toBe('sente')
  })

  it('select-piece: ８八の角を選択し、２二の角を取れる', () => {
    const state = game('select-piece')
    expect(state.selection).toEqual({ kind: 'square', square: { row: 7, col: 1 } })
    expect(state.legalTargets).toContainEqual({ row: 1, col: 7 })
  })

  it('drop-ready: 先手の駒台に角があり、まだ何も選んでいない', () => {
    const state = game('drop-ready')
    expect(state.position.turn).toBe('sente')
    expect(state.position.hands.sente.bishop).toBe(1)
    expect(state.selection).toBeNull()
    expect(state.legalTargets).toEqual([])
  })

  it('drop: 先手が持ち駒の角を選択している', () => {
    const state = game('drop')
    expect(state.position.turn).toBe('sente')
    expect(state.position.hands.sente.bishop).toBe(1)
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
    expect(game('promotion').pendingPromotion).toEqual({
      from: { row: 7, col: 1 },
      to: { row: 1, col: 7 }
    })
  })

  it('forced-promotion: 歩が一段目で自動で成り、通知が出ている', () => {
    const state = game('forced-promotion')
    expect(state.notice).toMatchObject({ kind: 'forcedPromotion', pieceType: 'pawn' })
    expect(pieceAt(state.position.board, { row: 0, col: 7 })).toEqual({
      type: 'pawn',
      owner: 'sente',
      promoted: true
    })
  })

  it('checkmate: 先手が詰ませて終局している', () => {
    expect(game('checkmate')).toMatchObject({
      status: 'finished',
      winner: 'sente',
      endReason: 'checkmate',
      inCheck: true
    })
    expect(notations('checkmate').at(-1)).toBe('▲５三銀打')
  })

  it('repetition: 千日手で引き分けになっている', () => {
    expect(game('repetition').kifu).toHaveLength(12)
    expect(game('repetition')).toMatchObject({
      status: 'finished',
      winner: null,
      endReason: 'repetition'
    })
  })

  it('history: 引き分けと連続王手の千日手を含む 12 件の固定の記録', () => {
    const { game: state, history } = SCENARIOS.history()
    expect(state.status).toBe('playing')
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

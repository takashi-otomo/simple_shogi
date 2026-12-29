import { describe, expect, it } from 'vitest'
import { calculateStats, createRecordId } from './history'
import type { GameRecord } from './types'

function record(id: string, overrides: Partial<GameRecord> = {}): GameRecord {
  return {
    id,
    startedAt: '2026-12-10T12:00:00.000Z',
    endedAt: '2026-12-10T12:10:00.000Z',
    winner: 'sente',
    endReason: 'checkmate',
    totalMoves: 80,
    elapsedSeconds: 600,
    senteSeconds: 300,
    goteSeconds: 300,
    ...overrides
  }
}

describe('calculateStats', () => {
  it('0 件ならすべて 0', () => {
    expect(calculateStats([])).toEqual({
      total: 0,
      senteWins: 0,
      goteWins: 0,
      senteWinRate: 0,
      goteWinRate: 0,
      draws: 0,
      checkmates: 0,
      resigns: 0,
      perpetualChecks: 0,
      timeouts: 0,
      averageMoves: 0,
      averageSeconds: 0
    })
  })

  it('勝敗数・勝率・終局理由・平均を求め、四捨五入する', () => {
    const records = [
      record('a', { winner: 'sente', endReason: 'checkmate', totalMoves: 10, elapsedSeconds: 100 }),
      record('b', { winner: 'sente', endReason: 'resign', totalMoves: 11, elapsedSeconds: 101 }),
      record('c', { winner: 'gote', endReason: 'resign', totalMoves: 11, elapsedSeconds: 101 })
    ]
    expect(calculateStats(records)).toEqual({
      total: 3,
      senteWins: 2,
      goteWins: 1,
      senteWinRate: 67, // 66.67
      goteWinRate: 33, // 33.33
      draws: 0,
      checkmates: 1,
      resigns: 2,
      perpetualChecks: 0,
      timeouts: 0,
      averageMoves: 11, // 10.67
      averageSeconds: 101 // 100.67
    })
  })

  it('引き分けと連続王手の千日手を数え、勝率の分母には引き分けも含める', () => {
    const records = [
      record('a', { winner: null, endReason: 'repetition' }),
      record('b', { winner: null, endReason: 'repetition' }),
      record('c', { winner: 'sente', endReason: 'perpetualCheck' }),
      record('d', { winner: 'gote', endReason: 'resign' })
    ]
    expect(calculateStats(records)).toMatchObject({
      total: 4,
      senteWins: 1,
      goteWins: 1,
      senteWinRate: 25,
      goteWinRate: 25,
      draws: 2,
      checkmates: 0,
      resigns: 1,
      perpetualChecks: 1
    })
  })

  it('端数が .5 の勝率・平均は切り上げる', () => {
    // 先手 1 勝 7 敗: 12.5% と 87.5%
    const records = Array.from({ length: 8 }, (_, i) =>
      record(`r${i}`, {
        winner: i === 0 ? 'sente' : 'gote',
        totalMoves: i < 4 ? 10 : 11,
        elapsedSeconds: i < 4 ? 60 : 61
      })
    )
    const stats = calculateStats(records)
    expect(stats.senteWinRate).toBe(13)
    expect(stats.goteWinRate).toBe(88)
    expect(stats.averageMoves).toBe(11) // 10.5
    expect(stats.averageSeconds).toBe(61) // 60.5
  })
})

describe('createRecordId', () => {
  it("'game_' + ミリ秒", () => {
    const now = new Date(2026, 11, 10, 21, 48, 30, 123)
    expect(createRecordId(now)).toBe(`game_${now.getTime()}`)
    expect(createRecordId(new Date(1234))).toBe('game_1234')
  })
})

describe('時間切れの記録', () => {
  it('calculateStats は時間切れを数える', () => {
    const r = record('a', { winner: 'gote', endReason: 'timeout' })
    expect(calculateStats([r]).timeouts).toBe(1)
  })
})

describe('運営が終わらせた対局', () => {
  it('局数には入れ、引き分けと勝率には入れない', () => {
    const stats = calculateStats([
      record('a', { winner: 'sente', endReason: 'resign' }),
      record('b', { winner: null, endReason: 'stopped' }),
      record('c', { winner: null, endReason: 'moveLimit' })
    ])
    expect(stats).toMatchObject({ total: 3, draws: 1, senteWinRate: 50 })
  })
})

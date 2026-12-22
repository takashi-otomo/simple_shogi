import { describe, expect, it } from 'vitest'
import { PAGE_SIZE, calculateStats, createRecordId, paginate, resultLabel } from './history'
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

describe('定数', () => {
  it('ページ件数', () => {
    expect(PAGE_SIZE).toBe(10)
  })
})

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

describe('paginate', () => {
  const items = Array.from({ length: 25 }, (_, i) => i + 1)

  it('page は 1 始まりで、既定の件数は 10', () => {
    expect(paginate(items, 1)).toEqual({
      items: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      page: 1,
      totalPages: 3
    })
    expect(paginate(items, 2).items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  })

  it('最終ページは端数だけ', () => {
    expect(paginate(items, 3)).toEqual({ items: [21, 22, 23, 24, 25], page: 3, totalPages: 3 })
  })

  it('ちょうど割り切れるときは余分なページを作らない', () => {
    expect(paginate(items.slice(0, 20), 2).totalPages).toBe(2)
  })

  it.each([0, -3])('page %i は 1 ページ目に丸める', (page) => {
    const result = paginate(items, page)
    expect(result.page).toBe(1)
    expect(result.items[0]).toBe(1)
  })

  it('大きすぎる page は最終ページに丸める', () => {
    expect(paginate(items, 99)).toEqual({ items: [21, 22, 23, 24, 25], page: 3, totalPages: 3 })
  })

  it('0 件でも totalPages は 1', () => {
    expect(paginate([], 1)).toEqual({ items: [], page: 1, totalPages: 1 })
    expect(paginate([], 5)).toEqual({ items: [], page: 1, totalPages: 1 })
  })

  it('pageSize を指定できる', () => {
    expect(paginate(items, 2, 7)).toEqual({
      items: [8, 9, 10, 11, 12, 13, 14],
      page: 2,
      totalPages: 4
    })
  })

  it('引数の配列を変更しない', () => {
    const source = [1, 2, 3]
    paginate(source, 1, 2)
    expect(source).toEqual([1, 2, 3])
  })
})

describe('resultLabel', () => {
  it.each([
    ['sente', 'checkmate', '先手の勝ち（詰み）'],
    ['gote', 'resign', '後手の勝ち（投了）'],
    ['sente', 'resign', '先手の勝ち（投了）'],
    ['gote', 'checkmate', '後手の勝ち（詰み）'],
    [null, 'repetition', '引き分け（千日手）'],
    ['sente', 'perpetualCheck', '先手の勝ち（連続王手の千日手）'],
    ['gote', 'perpetualCheck', '後手の勝ち（連続王手の千日手）']
  ] as const)('%s / %s → %s', (winner, endReason, expected) => {
    expect(resultLabel(record('a', { winner, endReason }))).toBe(expected)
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
  it('calculateStats は時間切れを数え、結果は「時間切れ」と表示する', () => {
    const r = record('a', { winner: 'gote', endReason: 'timeout' })
    expect(calculateStats([r]).timeouts).toBe(1)
    expect(resultLabel(r)).toBe('後手の勝ち（時間切れ）')
  })
})

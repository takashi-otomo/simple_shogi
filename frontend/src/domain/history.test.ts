import { describe, expect, it } from 'vitest'
import {
  HISTORY_STORAGE_KEY,
  MAX_RECORDS,
  PAGE_SIZE,
  calculateStats,
  clearHistory,
  createRecordId,
  loadHistory,
  paginate,
  removeRecord,
  resultLabel,
  saveRecord
} from './history'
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

/** window.localStorage とは独立した Storage */
function memoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value))
  }
}

const ids = (records: GameRecord[]) => records.map((r) => r.id)

describe('定数', () => {
  it('保存キー・最大件数・ページ件数', () => {
    expect(HISTORY_STORAGE_KEY).toBe('shogi_game_history_v2')
    expect(MAX_RECORDS).toBe(100)
    expect(PAGE_SIZE).toBe(10)
  })
})

describe('loadHistory', () => {
  it('何も保存されていなければ []', () => {
    expect(loadHistory(memoryStorage())).toEqual([])
  })

  it('保存した内容を読み込む', () => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([record('a'), record('b')]))
    expect(loadHistory(storage)).toEqual([record('a'), record('b')])
  })

  it('壊れた JSON なら []', () => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, '{not json')
    expect(loadHistory(storage)).toEqual([])
  })

  it.each(['{"id":"a"}', '"text"', '42', 'true', 'null'])('配列でない値 %s なら []', (raw) => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, raw)
    expect(loadHistory(storage)).toEqual([])
  })
})

describe('不正な要素を含む保存データ', () => {
  it('必要なフィールドが揃わない要素は捨てる', () => {
    const storage = memoryStorage()
    const invalid = [
      null,
      1,
      'a',
      {},
      { ...record('x'), id: undefined },
      { ...record('x'), startedAt: undefined },
      { ...record('x'), winner: 'draw' },
      { ...record('x'), endReason: undefined },
      { ...record('x'), totalMoves: '80' },
      { ...record('x'), goteSeconds: undefined }
    ]
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([record('a'), ...invalid, record('b')]))
    expect(loadHistory(storage)).toEqual([record('a'), record('b')])
  })
})

describe('saveRecord', () => {
  it('保存して、保存後の一覧を返す', () => {
    const storage = memoryStorage()
    const result = saveRecord(record('a'), storage)
    expect(result).toEqual([record('a')])
    expect(loadHistory(storage)).toEqual([record('a')])
  })

  it('先頭に追加する', () => {
    const storage = memoryStorage()
    saveRecord(record('a'), storage)
    const result = saveRecord(record('b'), storage)
    expect(ids(result)).toEqual(['b', 'a'])
    expect(ids(loadHistory(storage))).toEqual(['b', 'a'])
  })

  it('101 件目以降は古いものから捨てる', () => {
    const storage = memoryStorage()
    const existing = Array.from({ length: 100 }, (_, i) => record(`old${i}`))
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(existing))

    const result = saveRecord(record('new'), storage)

    expect(result).toHaveLength(100)
    expect(result[0].id).toBe('new')
    expect(result[99].id).toBe('old98')
    expect(loadHistory(storage)).toEqual(result)
  })

  it('保存済みの内容が壊れていても新しい 1 件を保存する', () => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, 'broken')
    expect(ids(saveRecord(record('a'), storage))).toEqual(['a'])
    expect(ids(loadHistory(storage))).toEqual(['a'])
  })
})

describe('removeRecord', () => {
  it('指定した id を削除して、削除後の一覧を返す', () => {
    const storage = memoryStorage()
    saveRecord(record('a'), storage)
    saveRecord(record('b'), storage)
    saveRecord(record('c'), storage)

    const result = removeRecord('b', storage)

    expect(ids(result)).toEqual(['c', 'a'])
    expect(ids(loadHistory(storage))).toEqual(['c', 'a'])
  })

  it('存在しない id なら何も変わらない', () => {
    const storage = memoryStorage()
    saveRecord(record('a'), storage)
    expect(ids(removeRecord('zzz', storage))).toEqual(['a'])
    expect(ids(loadHistory(storage))).toEqual(['a'])
  })
})

describe('clearHistory', () => {
  it('すべて削除して [] を返す', () => {
    const storage = memoryStorage()
    saveRecord(record('a'), storage)
    expect(clearHistory(storage)).toEqual([])
    expect(loadHistory(storage)).toEqual([])
  })
})

describe('storage を省略した場合', () => {
  it('localStorage に保存・読み込みする', () => {
    saveRecord(record('a'))
    saveRecord(record('b'))
    expect(JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) ?? 'null')).toEqual([
      record('b'),
      record('a')
    ])
    expect(ids(loadHistory())).toEqual(['b', 'a'])
  })

  it('removeRecord と clearHistory も localStorage を使う', () => {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([record('a'), record('b')]))
    removeRecord('a')
    expect(ids(loadHistory(localStorage))).toEqual(['b'])
    clearHistory()
    expect(loadHistory(localStorage)).toEqual([])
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
      checkmates: 0,
      resigns: 0,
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
      checkmates: 1,
      resigns: 2,
      averageMoves: 11, // 10.67
      averageSeconds: 101 // 100.67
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
    ['gote', 'checkmate', '後手の勝ち（詰み）']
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

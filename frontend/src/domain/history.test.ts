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

describe('引き分けと連続王手の千日手の記録', () => {
  const load = (value: unknown) => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([value]))
    return loadHistory(storage)
  }

  it('千日手の引き分け（winner が null）を読み込む', () => {
    const draw = record('a', { winner: null, endReason: 'repetition' })
    expect(load(draw)).toEqual([draw])
  })

  it('連続王手の千日手（勝者あり）を読み込む', () => {
    const lost = record('a', { winner: 'gote', endReason: 'perpetualCheck' })
    expect(load(lost)).toEqual([lost])
  })

  it('千日手なのに勝者がある記録は捨てる', () => {
    expect(load(record('a', { winner: 'sente', endReason: 'repetition' }))).toEqual([])
  })

  it.each(['checkmate', 'resign', 'perpetualCheck', 'timeout'] as const)(
    '勝者がないのに %s の記録は捨てる',
    (endReason) => {
      expect(load(record('a', { winner: null, endReason }))).toEqual([])
    }
  )
})

describe('時間切れ・対局者名・持ち時間の記録', () => {
  const load = (value: unknown) => {
    const storage = memoryStorage()
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([value]))
    return loadHistory(storage)
  }

  it('時間切れ（勝者あり）を読み込む', () => {
    const r = record('a', { winner: 'sente', endReason: 'timeout' })
    expect(load(r)).toEqual([r])
  })

  it('players と timeControl があれば読み込む。無くてもよい', () => {
    const r = record('a', {
      players: { sente: 'あ', gote: 'い' },
      timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }
    })
    expect(load(r)).toEqual([r])
    expect(load(record('b'))).toEqual([record('b')])
  })

  it.each([
    { players: { sente: 'あ' } },
    { players: 'x' },
    { timeControl: { mainSeconds: -1, byoyomiSeconds: 0 } },
    { timeControl: { mainSeconds: 60 } },
    { timeControl: { mainSeconds: '60', byoyomiSeconds: 0 } }
  ])('型の合わない設定の記録は捨てる %j', (bad) => {
    expect(load({ ...record('a'), ...bad })).toEqual([])
  })

  it('calculateStats は時間切れを数え、結果は「時間切れ」と表示する', () => {
    const r = record('a', { winner: 'gote', endReason: 'timeout' })
    expect(calculateStats([r]).timeouts).toBe(1)
    expect(resultLabel(r)).toBe('後手の勝ち（時間切れ）')
  })
})

describe('旧 Vue 版の履歴の引き継ぎ', () => {
  const LEGACY_KEY = 'shogi_game_history'

  function legacy(id: string, overrides: Record<string, unknown> = {}) {
    return {
      id,
      startTime: '2025-01-02T03:00:00.000Z',
      endTime: '2025-01-02T03:20:00.000Z',
      winner: 'gote',
      gameEndReason: 'resign',
      totalMoves: 55,
      senteTotalTime: 400,
      goteTotalTime: 500,
      gameElapsedTime: 900,
      ...overrides
    }
  }

  const converted = (id: string): GameRecord => ({
    id,
    startedAt: '2025-01-02T03:00:00.000Z',
    endedAt: '2025-01-02T03:20:00.000Z',
    winner: 'gote',
    endReason: 'resign',
    totalMoves: 55,
    elapsedSeconds: 900,
    senteSeconds: 400,
    goteSeconds: 500
  })

  function legacyStorage(value: unknown): Storage {
    const storage = memoryStorage()
    storage.setItem(LEGACY_KEY, JSON.stringify(value))
    return storage
  }

  it('新しい形式に変換して返し、新しいキーに保存する', () => {
    const storage = legacyStorage([legacy('a'), legacy('b')])
    const expected = [converted('a'), converted('b')]
    expect(loadHistory(storage)).toEqual(expected)
    expect(JSON.parse(storage.getItem(HISTORY_STORAGE_KEY) ?? 'null')).toEqual(expected)
  })

  it('旧キーは消さない', () => {
    const storage = legacyStorage([legacy('a')])
    const before = storage.getItem(LEGACY_KEY)
    loadHistory(storage)
    expect(storage.getItem(LEGACY_KEY)).toBe(before)
  })

  it('欠けている項目や型の合わない項目がある要素は捨てる', () => {
    const invalid = [
      null,
      'a',
      {},
      legacy('x', { id: 1 }),
      legacy('x', { startTime: undefined }),
      legacy('x', { endTime: undefined }),
      legacy('x', { winner: undefined }),
      legacy('x', { winner: 'draw' }),
      legacy('x', { gameEndReason: null }),
      legacy('x', { gameEndReason: 'repetition' }),
      legacy('x', { totalMoves: '55' }),
      legacy('x', { senteTotalTime: undefined }),
      legacy('x', { goteTotalTime: null }),
      legacy('x', { gameElapsedTime: undefined })
    ]
    const storage = legacyStorage([legacy('a'), ...invalid, legacy('b')])
    expect(ids(loadHistory(storage))).toEqual(['a', 'b'])
  })

  it('新しい順の先頭 100 件までを引き継ぐ', () => {
    const storage = legacyStorage(Array.from({ length: 101 }, (_, i) => legacy(`g${i}`)))
    const result = loadHistory(storage)
    expect(result).toHaveLength(100)
    expect(result[0].id).toBe('g0')
    expect(result[99].id).toBe('g99')
  })

  it.each([JSON.stringify([record('n')]), '[]', 'broken'])(
    '新しいキーが既にあれば（%s）旧キーは見ない',
    (raw) => {
      const storage = legacyStorage([legacy('a')])
      storage.setItem(HISTORY_STORAGE_KEY, raw)
      expect(ids(loadHistory(storage))).not.toContain('a')
      expect(storage.getItem(HISTORY_STORAGE_KEY)).toBe(raw)
    }
  )

  it('すべて削除した後に旧履歴は戻らない', () => {
    const storage = legacyStorage([legacy('a')])
    loadHistory(storage)
    clearHistory(storage)
    expect(loadHistory(storage)).toEqual([])
  })

  it.each(['{not json', '{"id":"a"}'])('旧キーの値が %s なら []', (raw) => {
    const storage = memoryStorage()
    storage.setItem(LEGACY_KEY, raw)
    expect(loadHistory(storage)).toEqual([])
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

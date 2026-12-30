import { cpuRecord } from '../../test/records'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameRecord } from '../../domain/record/types'
import { memoryStorage } from '../../test/memoryStorage'
import {
  HISTORY_STORAGE_KEY,
  createLocalStorageGameRecordRepository as repository
} from './localStorageGameRecordRepository'

const loadHistory = (storage?: Storage) => repository(storage).load()
const saveRecord = (r: GameRecord, storage?: Storage) => repository(storage).add(r)
const removeRecord = (id: string, storage?: Storage) => repository(storage).remove(id)
const clearHistory = (storage?: Storage) => repository(storage).clear()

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

const ids = (records: readonly GameRecord[]) => records.map((r) => r.id)

it('保存キー', () => {
  expect(HISTORY_STORAGE_KEY).toBe('shogi_game_history_v2')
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

  it('指せる手がない負け（勝者あり）を読み込む', () => {
    const stuck = record('a', { winner: 'sente', endReason: 'noMoves' })
    expect(load(stuck)).toEqual([stuck])
  })

  it('千日手なのに勝者がある記録は捨てる', () => {
    expect(load(record('a', { winner: 'sente', endReason: 'repetition' }))).toEqual([])
  })

  it.each(['checkmate', 'noMoves', 'resign', 'perpetualCheck', 'timeout', 'abandoned'] as const)(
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
    { timeControl: { mainSeconds: '60', byoyomiSeconds: 0 } },
    { timeControl: { mainSeconds: 60, byoyomiSeconds: 30, considerationCount: -1 } },
    { timeControl: { mainSeconds: 60, byoyomiSeconds: 30, counting: 'x' } }
  ])('型の合わない設定の記録は捨てる %j', (bad) => {
    expect(load({ ...record('a'), ...bad })).toEqual([])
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

describe('保存できない環境', () => {
  afterEach(() => vi.restoreAllMocks())

  it('例外を投げずに保存後の一覧を返し、console.error に出す', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const storage: Storage = {
      ...memoryStorage(),
      getItem: () => null,
      setItem: () => {
        throw new Error('容量超過')
      }
    }
    expect(ids(saveRecord(record('a'), storage))).toEqual(['a'])
    expect(error).toHaveBeenCalledOnce()
  })
})

describe('replaceAll', () => {
  it('保存した履歴をすべて置き換える', () => {
    const storage = memoryStorage()
    saveRecord(record('old'), storage)
    expect(ids(repository(storage).replaceAll([record('a'), record('b')]))).toEqual(['a', 'b'])
    expect(ids(loadHistory(storage))).toEqual(['a', 'b'])
  })

  it('上限を超えた古い記録は捨てる', () => {
    const storage = memoryStorage()
    const many = Array.from({ length: 101 }, (_, i) => record(`r${i}`))
    expect(repository(storage).replaceAll(many)).toHaveLength(100)
  })
})

describe('決まりに合わない保存済みの記録', () => {
  it('手数と指し手の列の長さが違っても、終了が開始より前でも、読み込みで捨てない', () => {
    const storage = memoryStorage()
    const odd = [
      record('a', { totalMoves: 80, moves: ['7776'] }),
      record('b', { endedAt: '2026-12-10T11:00:00.000Z' }),
      record('c', { elapsedSeconds: -1, senteSeconds: 1.5 })
    ]
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(odd))
    expect(loadHistory(storage)).toEqual(odd)
    expect(ids(saveRecord(record('new'), storage))).toEqual(['new', 'a', 'b', 'c'])
  })
})

describe('形勢を調べた結果', () => {
  const analysis = { version: 1, evaluations: [{ score: 0 }, { score: 3000, mate: 'sente' }] }
  const base = {
    id: 'a',
    startedAt: '2026-12-26T00:00:00.000Z',
    endedAt: '2026-12-26T00:10:00.000Z',
    winner: 'sente',
    endReason: 'resign',
    totalMoves: 1,
    elapsedSeconds: 600,
    senteSeconds: 300,
    goteSeconds: 300,
    moves: ['7776']
  } as const satisfies GameRecord

  afterEach(() => localStorage.clear())

  it('update で同じ id の記録だけに足し、読み直しても残る', () => {
    const records = repository()
    records.replaceAll([{ ...base, id: 'b' }, base])
    const updated = { ...base, analysis } as GameRecord
    expect(records.update(updated)).toEqual([{ ...base, id: 'b' }, updated])
    expect(records.load()).toEqual([{ ...base, id: 'b' }, updated])
    expect(records.update({ ...base, id: '無い' })).toHaveLength(2)
  })

  it.each([
    ['前の版', { ...analysis, version: 0 }],
    ['局面の数が合わない', { ...analysis, evaluations: [{ score: 0 }] }],
    ['点が範囲の外', { ...analysis, evaluations: [{ score: 0 }, { score: 9999 }] }],
    ['勝つ側がおかしい', { ...analysis, evaluations: [{ score: 0 }, { score: 0, mate: 'x' }] }]
  ])('使えない結果は外し、記録は残す: %s', (_, broken) => {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify([{ ...base, analysis: broken }]))
    expect(repository().load()).toEqual([base])
  })
})

describe('待ったの有無の保存', () => {
  it('usedUndo の無い前の記録も、ある記録も読める', () => {
    const storage = memoryStorage()
    const history = repository(storage)
    history.replaceAll([cpuRecord({ usedUndo: true }), cpuRecord()])
    expect(history.load().map((record) => record.usedUndo)).toEqual([true, undefined])
  })
})

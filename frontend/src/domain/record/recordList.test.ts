import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../types'
import { MAX_RECORDS, prependRecord } from './recordList'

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

describe('prependRecord', () => {
  it('上限は 100 件', () => {
    expect(MAX_RECORDS).toBe(100)
  })

  it('先頭に足す。元の一覧は変えない', () => {
    const before = [record('a')]
    expect(prependRecord(before, record('b')).map((r) => r.id)).toEqual(['b', 'a'])
    expect(before).toEqual([record('a')])
  })

  it('上限を超えたら古いものから捨てる', () => {
    const before = Array.from({ length: MAX_RECORDS }, (_, i) => record(`old${i}`))
    const after = prependRecord(before, record('new'))
    expect(after).toHaveLength(MAX_RECORDS)
    expect(after[0].id).toBe('new')
    expect(after.at(-1)?.id).toBe('old98')
  })
})

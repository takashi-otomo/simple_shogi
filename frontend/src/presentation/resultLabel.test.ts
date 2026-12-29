import { describe, expect, it } from 'vitest'
import type { GameRecord } from '../domain/record/types'
import { resultLabel } from './resultLabel'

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

describe('resultLabel', () => {
  it.each([
    ['sente', 'checkmate', '先手の勝ち（詰み）'],
    ['gote', 'resign', '後手の勝ち（投了）'],
    ['sente', 'resign', '先手の勝ち（投了）'],
    ['gote', 'checkmate', '後手の勝ち（詰み）'],
    [null, 'repetition', '引き分け（千日手）'],
    ['sente', 'perpetualCheck', '先手の勝ち（連続王手の千日手）'],
    ['gote', 'perpetualCheck', '後手の勝ち（連続王手の千日手）'],
    ['gote', 'timeout', '後手の勝ち（時間切れ）'],
    ['gote', 'abandoned', '後手の勝ち（通信切れ）'],
    [null, 'moveLimit', '引き分け（手数の上限）'],
    [null, 'stopped', '勝敗なし（運営による終了）'],
    ['sente', 'noMoves', '先手の勝ち（指せる手なし）']
  ] as const)('%s / %s → %s', (winner, endReason, expected) => {
    expect(resultLabel(record('a', { winner, endReason }))).toBe(expected)
  })
})

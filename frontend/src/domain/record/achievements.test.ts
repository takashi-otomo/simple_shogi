import { describe, expect, it } from 'vitest'
import {
  ACHIEVEMENT_IDS,
  addGame,
  addTsumeSolved,
  emptyProgress,
  progressFromHistory
} from './achievements'
import { cpuRecord } from '../../test/records'
import { CPU_STYLES } from '../cpu/style'

const later = '2026-12-27T00:00:00.000Z'

describe('ACHIEVEMENT_IDS', () => {
  it('26 個ある（id は保存に残るので、後から変えない）', () => {
    expect(ACHIEVEMENT_IDS).toEqual([
      ...Array.from({ length: 20 }, (_, i) => i + 1).map((level) => `win-level-${level}`),
      'win-handicap-giver',
      'win-handicap-receiver',
      'win-all-styles',
      'tsume-10',
      'tsume-30',
      'tsume-100'
    ])
  })
})

describe('addGame', () => {
  it('平手で CPU に勝つと、そのレベルの初勝利になる', () => {
    const record = cpuRecord({ level: 3 })
    const { progress, earned } = addGame(emptyProgress, record)
    expect(earned).toEqual(['win-level-3'])
    expect(progress.achieved['win-level-3']).toEqual({
      achievedAt: record.endedAt,
      usedUndo: false
    })
  })

  it('レベル 21 からの勝ちは、レベルの目標にしない', () => {
    expect(addGame(emptyProgress, cpuRecord({ level: 21 })).earned).toEqual([])
  })

  it('負け・引き分け・人どうしは数えない', () => {
    for (const record of [
      cpuRecord({ result: 'loss', style: 'bougin' }),
      cpuRecord({ result: 'draw', style: 'bougin' }),
      { ...cpuRecord(), cpu: undefined }
    ]) {
      expect(addGame(emptyProgress, record)).toEqual({ progress: emptyProgress, earned: [] })
    }
  })

  it('駒落ちはレベルの達成にせず、人が落とす側か落とされる側かで分ける', () => {
    // CPU が後手（上手）なら、人は下手
    expect(addGame(emptyProgress, cpuRecord({ handicap: 'two', side: 'gote' })).earned).toEqual([
      'win-handicap-receiver'
    ])
    expect(addGame(emptyProgress, cpuRecord({ handicap: 'two', side: 'sente' })).earned).toEqual([
      'win-handicap-giver'
    ])
  })

  it('2 回目は新しい達成にならず、時刻は最初のまま', () => {
    const first = addGame(emptyProgress, cpuRecord()).progress
    const { progress, earned } = addGame(first, cpuRecord({ endedAt: later }))
    expect(earned).toEqual([])
    expect(progress.achieved).toEqual(first.achieved)
  })

  it('待ったを使った勝ちは印を付け、後で待ったなしで勝つと外す（時刻は最初のまま）', () => {
    const first = addGame(emptyProgress, cpuRecord({ usedUndo: true })).progress
    expect(first.achieved['win-level-1']?.usedUndo).toBe(true)
    const second = addGame(first, cpuRecord({ endedAt: later })).progress
    expect(second.achieved['win-level-1']).toEqual({
      achievedAt: first.achieved['win-level-1']!.achievedAt,
      usedUndo: false
    })
    const third = addGame(second, cpuRecord({ usedUndo: true })).progress
    expect(third.achieved['win-level-1']?.usedUndo).toBe(false)
  })

  it('名前のある戦法すべてに勝つと達成になる。待ったの印は、どれかの戦法に残る間だけ', () => {
    let progress = emptyProgress
    CPU_STYLES.forEach((style, i) => {
      const result = addGame(progress, cpuRecord({ style, usedUndo: i === 0 }))
      progress = result.progress
      expect(result.earned.includes('win-all-styles')).toBe(i === CPU_STYLES.length - 1)
    })
    expect(progress.achieved['win-all-styles']?.usedUndo).toBe(true)
    progress = addGame(progress, cpuRecord({ style: CPU_STYLES[0] })).progress
    expect(progress.achieved['win-all-styles']?.usedUndo).toBe(false)
  })
})

describe('addTsumeSolved', () => {
  it('解いた問題の数が 10・30・100 に届くと達成になる', () => {
    expect(addTsumeSolved(emptyProgress, 9, later).earned).toEqual([])
    const ten = addTsumeSolved(emptyProgress, 10, later)
    expect(ten.earned).toEqual(['tsume-10'])
    expect(addTsumeSolved(ten.progress, 100, later).earned).toEqual(['tsume-30', 'tsume-100'])
  })
})

describe('progressFromHistory', () => {
  it('新しい順の履歴を古い順にたどり、最初に勝った時刻で達成にする', () => {
    const old = cpuRecord({ endedAt: '2026-12-01T00:00:00.000Z', usedUndo: true })
    const recent = cpuRecord({ endedAt: '2026-12-02T00:00:00.000Z' })
    const progress = progressFromHistory([recent, old], 10, later)
    expect(progress.achieved['win-level-1']).toEqual({ achievedAt: old.endedAt, usedUndo: false })
    expect(progress.achieved['tsume-10']).toEqual({ achievedAt: later, usedUndo: false })
  })
})

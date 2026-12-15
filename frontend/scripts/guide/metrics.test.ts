import { describe, expect, it } from 'vitest'
import { formatMetrics, summarizeMetrics } from './metrics'

describe('summarizeMetrics', () => {
  it('枚数・時間・容量・段階ごとの件数・手動調整の件数をまとめる', () => {
    const metrics = summarizeMetrics({
      shots: 4,
      failed: 1,
      elapsedMs: 10_000,
      imageBytes: [100_000, 200_000, 300_000, 400_000],
      findings: [
        [{ level: 'warning' }, { level: 'recommend' }],
        [],
        [{ level: 'recommend' }],
        [{ level: 'error' }]
      ],
      adjustCount: 2
    })
    expect(metrics).toEqual({
      shots: 4,
      failed: 1,
      seconds: 10,
      secondsPerShot: 2.5,
      totalMB: 1,
      averageKB: 250,
      flagged: 3,
      errors: 1,
      warnings: 1,
      recommends: 2,
      adjustCount: 2
    })
  })

  it('撮影がなければ 1 枚あたりは 0', () => {
    const metrics = summarizeMetrics({
      shots: 0,
      failed: 0,
      elapsedMs: 0,
      imageBytes: [],
      findings: [],
      adjustCount: 0
    })
    expect(metrics.secondsPerShot).toBe(0)
    expect(metrics.averageKB).toBe(0)
  })
})

describe('formatMetrics', () => {
  it('1 行の要約にする', () => {
    expect(
      formatMetrics({
        shots: 20,
        failed: 0,
        seconds: 61.23,
        secondsPerShot: 3.06,
        totalMB: 2.04,
        averageKB: 102.1,
        flagged: 6,
        errors: 0,
        warnings: 0,
        recommends: 7,
        adjustCount: 0
      })
    ).toBe(
      '計測: 20 枚（失敗 0）・撮影 61.2 秒（1 枚あたり 3.1 秒）・画像 2.0 MB（1 枚あたり 102 KB）・要確認 6 枚（エラー 0・警告 0・推奨 7）・手動調整 0 件'
    )
  })
})

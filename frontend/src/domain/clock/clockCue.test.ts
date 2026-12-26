import { describe, expect, it } from 'vitest'
import { clockCue, secondsLeft, type ClockCue } from './clockCue'
import { clockLimit } from './timeControl'
import type { TimeControl } from './types'

/** 1 手番を考え続け、atMs の順に時計を読んだときに鳴る音（[経過ミリ秒, 音]） */
function cues(tc: TimeControl, atMs: number[], usedMs = 0, usedConsiderations = 0) {
  const limits = atMs.map((ms) => clockLimit(tc, usedMs, ms, usedConsiderations))
  return limits.flatMap((limit, i) => {
    const cue = clockCue(limits[i - 1] ?? null, limit)
    return cue ? [[atMs[i], cue] as [number, ClockCue]] : []
  })
}

/** 0 から end まで 200ms ごと（画面の更新の間隔） */
const ticks = (end: number) => Array.from({ length: end / 200 + 1 }, (_, i) => i * 200)

const countdown = (firstMs: number): [number, ClockCue][] =>
  [0, 1, 2, 3, 4].map((i) => [firstMs + i * 1000, 'countdown'])

describe('clockCue', () => {
  it('秒読み: 残り 10 秒で一度、残り 5 秒からは 1 秒ごとに鳴らす', () => {
    const tc = { mainSeconds: 0, byoyomiSeconds: 30 }
    expect(cues(tc, ticks(30_000))).toEqual([[20_000, 'tenSeconds'], ...countdown(25_000)])
  })

  it('秒読み: 持ち時間が残っている間は鳴らさない', () => {
    const tc = { mainSeconds: 8, byoyomiSeconds: 30 }
    expect(cues(tc, ticks(8000))).toEqual([])
  })

  it('切れ負け: 持ち時間の残りで鳴らす', () => {
    const tc = { mainSeconds: 60, byoyomiSeconds: 0 }
    expect(cues(tc, ticks(60_000))).toEqual([[50_000, 'tenSeconds'], ...countdown(55_000)])
  })

  it('切れ負け: 手番の最初から 5 秒以下なら、その秒の音を鳴らす', () => {
    const tc = { mainSeconds: 60, byoyomiSeconds: 0 }
    expect(cues(tc, [0, 200], 57_000)).toEqual([[0, 'countdown']])
  })

  it('考慮時間: 使い始めに一度ずつ知らせ、回数が残る間は秒を鳴らさない', () => {
    const tc = { mainSeconds: 0, byoyomiSeconds: 10, considerationCount: 2 }
    expect(cues(tc, ticks(130_000))).toEqual([
      [10_000, 'consideration'],
      [70_000, 'consideration'],
      // 最後の 1 回は、残りを使い切ると負けなので鳴らす
      [120_000, 'tenSeconds'],
      ...countdown(125_000)
    ])
  })

  it('考慮時間: 使い切ったあとの秒読みは、秒読みと同じに鳴らす', () => {
    const tc = { mainSeconds: 0, byoyomiSeconds: 10, considerationCount: 1 }
    expect(cues(tc, ticks(10_000), 0, 1)).toEqual([[0, 'tenSeconds'], ...countdown(5000)])
  })

  it('秒が飛んだら、今の秒の音だけを鳴らす', () => {
    const tc = { mainSeconds: 0, byoyomiSeconds: 30 }
    expect(cues(tc, [0, 27_000])).toEqual([[27_000, 'countdown']])
    expect(cues(tc, [0, 23_000])).toEqual([])
  })
})

describe('secondsLeft', () => {
  it('時間切れまでの残り。考慮時間が残っている間と、秒読み前の持ち時間は null', () => {
    const byoyomi = { mainSeconds: 60, byoyomiSeconds: 30, considerationCount: 1 }
    expect(secondsLeft(clockLimit(byoyomi, 0, 0))).toBeNull()
    expect(secondsLeft(clockLimit(byoyomi, 60_000, 0))).toBeNull()
    expect(secondsLeft(clockLimit(byoyomi, 60_000, 21_000, 1))).toBe(9)
    expect(secondsLeft(clockLimit({ mainSeconds: 60, byoyomiSeconds: 0 }, 52_000, 0))).toBe(8)
  })
})

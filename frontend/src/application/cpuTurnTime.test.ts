import { describe, expect, it } from 'vitest'
import { clockLimit } from '../domain/clock/timeControl'
import type { TimeControl } from '../domain/clock/types'
import { CPU_LEVELS } from '../domain/cpu/levels'
import { cpuTurnTime } from './cpuTurnTime'

const timeOf = (level: (typeof CPU_LEVELS)[number], tc: TimeControl, usedSeconds = 0) =>
  cpuTurnTime(level, clockLimit(tc, usedSeconds * 1000, 0), tc.counting)

const SUDDEN: TimeControl = { mainSeconds: 300, byoyomiSeconds: 0 }
const BYOYOMI: TimeControl = { mainSeconds: 0, byoyomiSeconds: 10 }

describe('cpuTurnTime', () => {
  it('時間制限がなくても、段階 11 以上は待たせすぎないように 10 秒で切り上げる', () => {
    for (const level of CPU_LEVELS.slice(10)) {
      expect(cpuTurnTime(level, null)).toEqual({
        waitMs: 700,
        stopAfterMs: 10_000,
        thinksLonger: false
      })
    }
  })

  it('時間制限がなければ、段階 10 までは切り上げず、長く考えない', () => {
    for (const level of CPU_LEVELS.slice(0, 10)) {
      expect(cpuTurnTime(level, null)).toEqual({ waitMs: 700, thinksLonger: false })
    }
  })

  it('どの段階も、残りが少ないほど早く指す', () => {
    for (const level of CPU_LEVELS) {
      const waits = [0, 290, 298, 299].map((used) => timeOf(level, SUDDEN, used).waitMs)
      expect(waits[0]).toBe(700)
      expect(waits[1]).toBeLessThan(waits[0])
      expect(waits[2]).toBeLessThan(waits[1])
      expect(waits[3]).toBeLessThanOrEqual(waits[2])
    }
  })

  it('考えるのを切り上げるのは段階 7 以上だけ', () => {
    const stops = CPU_LEVELS.map((level) => timeOf(level, SUDDEN, 290).stopAfterMs)
    expect(stops.slice(0, 6)).toEqual(Array(6).fill(undefined))
    expect(stops.slice(6).every((ms) => ms !== undefined && ms <= 1000)).toBe(true)
  })

  it('秒読みの中で指す。考慮時間は当てにしない', () => {
    expect(timeOf(7, BYOYOMI).stopAfterMs).toBe(8500)
    expect(timeOf(7, { ...BYOYOMI, considerationCount: 10 }).stopAfterMs).toBe(8500)
  })

  it('時間が余っていても、10 秒を超えて考えない', () => {
    expect(timeOf(10, { mainSeconds: 3600, byoyomiSeconds: 60 }).stopAfterMs).toBe(10_000)
  })

  it('ストップウォッチ方式では、1 分未満は減らないので残りを分けて使わない', () => {
    const left20 = { mainSeconds: 300, byoyomiSeconds: 0 } as const
    expect(timeOf(9, left20, 280).stopAfterMs).toBe(370)
    expect(timeOf(9, { ...left20, counting: 'stopwatch' }, 280).stopAfterMs).toBe(10_000)
  })

  it('5 分の切れ負けで、毎回いっぱいまで考えて受け渡しに 0.1 秒かかっても、200 手は時間切れにならない', () => {
    let usedMs = 0
    for (let move = 0; move < 200; move += 1) {
      const { waitMs, stopAfterMs = 0 } = cpuTurnTime(10, clockLimit(SUDDEN, usedMs, 0))
      usedMs += Math.max(waitMs, stopAfterMs) + 100
    }
    expect(clockLimit(SUDDEN, usedMs, 0).timedOut).toBe(false)
  })

  it('長く考えるのは、段階 9 以上で余裕があるときだけ', () => {
    const longer = (used: number) =>
      CPU_LEVELS.filter((level) => timeOf(level, SUDDEN, used).thinksLonger)
    expect(longer(0)).toEqual(CPU_LEVELS.slice(8))
    expect(longer(280)).toEqual([])
  })
})

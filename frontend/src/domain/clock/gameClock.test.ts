import { describe, expect, it } from 'vitest'
import type { GameStatus } from '../game/types'
import type { Player } from '../shogi/types'
import type { TimeControl } from './types'
import { advanceClock, idleClock, readClock, withTimeControl, type GameClock } from './gameClock'

const T0 = 1_000_000
const ZERO = { elapsed: 0, sente: 0, gote: 0, currentThink: 0, limits: null, timedOut: null }

/** [状態, 手番, 開始からのミリ秒] を順に反映する */
function run(timeControl: TimeControl | undefined, ...steps: [GameStatus, Player, number][]) {
  return steps.reduce<GameClock>(
    (clock, [status, turn, ms]) => advanceClock(clock, status, turn, T0 + ms),
    withTimeControl(idleClock(), timeControl)
  )
}
const read = (clock: GameClock, ms: number) => readClock(clock, T0 + ms)

describe('対局前', () => {
  it('時刻が進んでもすべて 0', () => {
    expect(read(idleClock(), 60_000)).toEqual(ZERO)
  })

  it('対局中を経ずに終局の状態になっても、すべて 0', () => {
    const clock = run({ mainSeconds: 60, byoyomiSeconds: 0 }, ['finished', 'gote', 0])
    expect(read(clock, 60_000)).toEqual(ZERO)
  })
})

describe('消費時間の積算', () => {
  it('対局中は、経過・この手の時間・手番の側の合計が、いっしょに進む', () => {
    const clock = run(undefined, ['playing', 'sente', 0])
    expect(read(clock, 5999)).toMatchObject({ elapsed: 5, sente: 5, gote: 0, currentThink: 5 })
  })

  it('手番が変わると、直前の手番の合計に足す', () => {
    const clock = run(undefined, ['playing', 'sente', 0], ['playing', 'gote', 5000])
    expect(read(clock, 8000)).toMatchObject({ elapsed: 8, sente: 5, gote: 3, currentThink: 3 })
  })

  it('積算の途中では秒に切り捨てない', () => {
    const clock = run(
      undefined,
      ['playing', 'sente', 0],
      ['playing', 'gote', 1600],
      ['playing', 'sente', 2600],
      ['playing', 'gote', 4200]
    )
    expect(read(clock, 4200).sente).toBe(3)
  })

  it('同じ状態を何度反映しても、同じ値のまま変わらない', () => {
    const clock = run(undefined, ['playing', 'sente', 0])
    expect(advanceClock(clock, 'playing', 'sente', T0 + 9000)).toBe(clock)
  })

  it('元の値を書き換えない', () => {
    const clock = run(undefined, ['playing', 'sente', 0])
    const before = structuredClone(clock)
    advanceClock(clock, 'playing', 'gote', T0 + 5000)
    expect(clock).toEqual(before)
  })

  it('待ったで手番が戻っても、使った時間は戻らない', () => {
    const clock = run(
      undefined,
      ['playing', 'sente', 0],
      ['playing', 'gote', 5000],
      ['playing', 'sente', 7000]
    )
    expect(read(clock, 7000)).toMatchObject({ elapsed: 7, sente: 5, gote: 2, currentThink: 0 })
  })
})

describe('終局', () => {
  it('投了: 手番の側に最後の時間を足し、その後は進まない', () => {
    const clock = run(undefined, ['playing', 'sente', 0], ['finished', 'sente', 5000])
    const final = { ...ZERO, elapsed: 5, sente: 5 }
    expect(read(clock, 5000)).toEqual(final)
    expect(read(clock, 90_000)).toEqual(final)
  })

  it('詰み: 手番の交代と終局が同時でも、指した側に足す', () => {
    const clock = run(undefined, ['playing', 'sente', 0], ['finished', 'gote', 7000])
    expect(read(clock, 9000)).toEqual({ ...ZERO, elapsed: 7, sente: 7 })
  })

  it('対局前に戻すと 0 になり、次の対局へ引き継がない', () => {
    const idle = run(undefined, ['playing', 'sente', 0], ['idle', 'sente', 5000])
    expect(read(idle, 6000)).toEqual(ZERO)
    const next = advanceClock(idle, 'playing', 'sente', T0 + 30_000)
    expect(read(next, 33_000)).toMatchObject({ elapsed: 3, sente: 3, currentThink: 3 })
  })
})

describe('時間切れ', () => {
  it('時間制限なし（0 と 0）では、残りも時間切れもない', () => {
    const clock = run({ mainSeconds: 0, byoyomiSeconds: 0 }, ['playing', 'sente', 0])
    expect(read(clock, 999_000)).toMatchObject({ limits: null, timedOut: null })
  })

  it.each<[string, TimeControl]>([
    ['切れ負け', { mainSeconds: 10, byoyomiSeconds: 0 }],
    ['秒読み', { mainSeconds: 0, byoyomiSeconds: 10 }]
  ])('%s: 残り 1 ミリ秒では切れず、ちょうど 0 秒で切れる', (_label, timeControl) => {
    const clock = run(timeControl, ['playing', 'sente', 0])
    expect(read(clock, 9999).timedOut).toBeNull()
    expect(read(clock, 10_000).timedOut).toBe('sente')
  })

  it('後手番では後手の時間切れになる', () => {
    const timeControl = { mainSeconds: 10, byoyomiSeconds: 0 }
    const clock = run(timeControl, ['playing', 'sente', 0], ['playing', 'gote', 4000])
    expect(read(clock, 13_999)).toMatchObject({ timedOut: null })
    expect(read(clock, 14_000)).toMatchObject({
      timedOut: 'gote',
      limits: { sente: { mainLeft: 6 }, gote: { mainLeft: 0 } }
    })
  })

  it('秒読みは手番ごとに満タンから始まる', () => {
    const timeControl = { mainSeconds: 0, byoyomiSeconds: 10 }
    const clock = run(
      timeControl,
      ['playing', 'sente', 0],
      ['playing', 'gote', 7000],
      ['playing', 'sente', 8000]
    )
    expect(read(clock, 8000).limits?.sente).toEqual({
      mainLeft: 0,
      byoyomiLeft: 10,
      inByoyomi: true
    })
  })

  it('終局したら時間切れの印は消える', () => {
    const timeControl = { mainSeconds: 10, byoyomiSeconds: 0 }
    const clock = run(timeControl, ['playing', 'sente', 0], ['finished', 'sente', 10_000])
    expect(read(clock, 10_000).timedOut).toBeNull()
  })
})

describe('考慮時間と計り方を、手番をまたいで反映する', () => {
  it('ストップウォッチ方式では、残り時間は切り捨てて引き、消費時間はそのまま記録する', () => {
    const clock = run(
      { mainSeconds: 300, byoyomiSeconds: 30, counting: 'stopwatch' },
      ['playing', 'sente', 0],
      ['playing', 'gote', 59_000],
      ['playing', 'sente', 149_000]
    )
    const state = read(clock, 149_000)
    expect(state).toMatchObject({ sente: 59, gote: 90 })
    expect(state.limits?.sente.mainLeft).toBe(300)
    expect(state.limits?.gote.mainLeft).toBe(240)
  })

  it('使った考慮時間は、次の自分の番でも減ったまま。相手の回数は減らない', () => {
    const clock = run(
      { mainSeconds: 0, byoyomiSeconds: 30, considerationCount: 3 },
      ['playing', 'sente', 0],
      ['playing', 'gote', 45_000],
      ['playing', 'sente', 50_000]
    )
    const { limits, timedOut } = read(clock, 50_000)
    expect(limits?.sente).toMatchObject({
      byoyomiLeft: 30,
      consideration: { left: 2, active: false }
    })
    expect(limits?.gote.consideration).toEqual({ left: 3, active: false })
    expect(timedOut).toBeNull()
  })
})

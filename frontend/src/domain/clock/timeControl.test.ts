import { describe, expect, it } from 'vitest'
import { clockLimit, isUnlimited, spend, UNSPENT } from './timeControl'

describe('isUnlimited', () => {
  it('両方 0 なら時間制限なし', () => {
    expect(isUnlimited({ mainSeconds: 0, byoyomiSeconds: 0 })).toBe(true)
  })
  it('どちらかがあれば制限あり', () => {
    expect(isUnlimited({ mainSeconds: 600, byoyomiSeconds: 0 })).toBe(false)
    expect(isUnlimited({ mainSeconds: 0, byoyomiSeconds: 30 })).toBe(false)
  })
})

describe('clockLimit', () => {
  const sudden = { mainSeconds: 60, byoyomiSeconds: 0 }
  const withByoyomi = { mainSeconds: 60, byoyomiSeconds: 30 }
  const byoyomiOnly = { mainSeconds: 0, byoyomiSeconds: 30 }

  describe('持ち時間が残っている間', () => {
    it('手番でなければ使った分だけ減る（秒は切り上げ）', () => {
      expect(clockLimit(sudden, 10_500, 0)).toEqual({
        mainLeft: 50,
        byoyomiLeft: null,
        inByoyomi: false,
        timedOut: false
      })
    })
    it('考慮中の時間も引く', () => {
      expect(clockLimit(withByoyomi, 10_000, 5_001)).toEqual({
        mainLeft: 45,
        byoyomiLeft: 30,
        inByoyomi: false,
        timedOut: false
      })
    })
    it('残り 1ms でも 1 秒と表示する', () => {
      expect(clockLimit(sudden, 59_999, 0).mainLeft).toBe(1)
    })
  })

  describe('切れ負け（秒読みなし）', () => {
    it('ちょうど使い切った瞬間に時間切れ', () => {
      expect(clockLimit(sudden, 40_000, 20_000)).toEqual({
        mainLeft: 0,
        byoyomiLeft: null,
        inByoyomi: false,
        timedOut: true
      })
    })
    it('1ms 手前では時間切れでない', () => {
      expect(clockLimit(sudden, 40_000, 19_999).timedOut).toBe(false)
    })
  })

  describe('秒読み', () => {
    it('持ち時間を使い切った瞬間に秒読みへ入る（満タン）', () => {
      expect(clockLimit(withByoyomi, 40_000, 20_000)).toEqual({
        mainLeft: 0,
        byoyomiLeft: 30,
        inByoyomi: true,
        timedOut: false
      })
    })
    it('手番の途中で秒読みに切り替わる。入ってからの経過で減る', () => {
      // 持ち時間は 20 秒残っていて、25.5 秒考えた → 秒読みに入って 5.5 秒
      expect(clockLimit(withByoyomi, 40_000, 25_500)).toEqual({
        mainLeft: 0,
        byoyomiLeft: 25,
        inByoyomi: true,
        timedOut: false
      })
    })
    it('秒読みを使い切ると時間切れ', () => {
      expect(clockLimit(withByoyomi, 40_000, 50_000).timedOut).toBe(true)
      expect(clockLimit(withByoyomi, 40_000, 49_999)).toMatchObject({
        byoyomiLeft: 1,
        timedOut: false
      })
    })
    it('前の手番で秒読みだった人も、手番ごとに満タンから始まる', () => {
      expect(clockLimit(withByoyomi, 75_000, 0)).toEqual({
        mainLeft: 0,
        byoyomiLeft: 30,
        inByoyomi: true,
        timedOut: false
      })
      expect(clockLimit(withByoyomi, 75_000, 10_000).byoyomiLeft).toBe(20)
      expect(clockLimit(withByoyomi, 75_000, 30_000).timedOut).toBe(true)
    })
  })

  describe('最初から秒読み（持ち時間 0）', () => {
    it('手番の最初から秒読み', () => {
      expect(clockLimit(byoyomiOnly, 0, 0)).toEqual({
        mainLeft: 0,
        byoyomiLeft: 30,
        inByoyomi: true,
        timedOut: false
      })
    })
    it('使った合計に関係なく手番ごとにリセットされ、超えたら時間切れ', () => {
      expect(clockLimit(byoyomiOnly, 100_000, 12_000).byoyomiLeft).toBe(18)
      expect(clockLimit(byoyomiOnly, 100_000, 30_000).timedOut).toBe(true)
    })
  })

  it('時間制限なしで呼ばれても時間切れにしない', () => {
    expect(clockLimit({ mainSeconds: 0, byoyomiSeconds: 0 }, 999_999, 999_999).timedOut).toBe(false)
  })
})

describe('考慮時間', () => {
  // 持ち時間 1 分、秒読み 30 秒、考慮時間 1 分 × 2 回
  const tc = { mainSeconds: 60, byoyomiSeconds: 30, considerationCount: 2 }
  const used = 60_000

  it('秒読みの間は使わない', () => {
    expect(clockLimit(tc, used, 29_999)).toMatchObject({
      byoyomiLeft: 1,
      consideration: { left: 2, active: false },
      timedOut: false
    })
  })

  it('秒読みを過ぎると 1 回使い、1 分ずつ次の回に進む', () => {
    expect(clockLimit(tc, used, 30_000)).toMatchObject({
      byoyomiLeft: 60,
      consideration: { left: 1, active: true },
      timedOut: false
    })
    expect(clockLimit(tc, used, 89_999)).toMatchObject({
      byoyomiLeft: 1,
      consideration: { left: 1, active: true }
    })
    expect(clockLimit(tc, used, 90_000)).toMatchObject({
      byoyomiLeft: 60,
      consideration: { left: 0, active: true },
      timedOut: false
    })
  })

  it('最後の回を使い切ると時間切れ', () => {
    expect(clockLimit(tc, used, 149_999).timedOut).toBe(false)
    expect(clockLimit(tc, used, 150_000)).toMatchObject({ byoyomiLeft: 0, timedOut: true })
  })

  it('前の手番までに使った回数を引く。使い切っていれば、秒読みだけになる', () => {
    expect(clockLimit(tc, used, 30_000, 1)).toMatchObject({
      consideration: { left: 0, active: true },
      timedOut: false
    })
    expect(clockLimit(tc, used, 30_000, 2).timedOut).toBe(true)
  })

  it('秒読みがなければ、考慮時間は使えない', () => {
    const limit = clockLimit({ ...tc, byoyomiSeconds: 0 }, used, 0)
    expect(limit.timedOut).toBe(true)
    expect(limit.consideration).toBeUndefined()
  })

  it('途中で指しても、使い始めた回は使ったことになる', () => {
    expect(spend(tc, { chargedMs: used, considerations: 0 }, 29_999).considerations).toBe(0)
    expect(spend(tc, { chargedMs: used, considerations: 0 }, 30_000).considerations).toBe(1)
    expect(spend(tc, { chargedMs: used, considerations: 1 }, 40_000).considerations).toBe(2)
  })

  it('持ち時間の途中から考え続けたときは、持ち時間と秒読みを過ぎてから使う', () => {
    expect(spend(tc, UNSPENT, 89_999).considerations).toBe(0)
    expect(spend(tc, UNSPENT, 90_000).considerations).toBe(1)
  })
})

describe('時間の計り方', () => {
  const tc = { mainSeconds: 300, byoyomiSeconds: 30 }

  it('チェスクロック方式は、使った時間をすべて引く', () => {
    const once = spend(tc, UNSPENT, 30_500)
    expect(spend(tc, once, 30_500).chargedMs).toBe(61_000)
  })

  it('ストップウォッチ方式は、1 手ごとに 1 分未満を切り捨てる', () => {
    const stopwatch = { ...tc, counting: 'stopwatch' as const }
    expect(spend(stopwatch, UNSPENT, 59_999).chargedMs).toBe(0)
    expect(spend(stopwatch, UNSPENT, 60_000).chargedMs).toBe(60_000)
    expect(spend(stopwatch, { chargedMs: 60_000, considerations: 0 }, 179_999).chargedMs).toBe(
      180_000
    )
  })
})

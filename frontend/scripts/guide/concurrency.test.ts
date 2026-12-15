import { describe, expect, it } from 'vitest'
import { mapWithConcurrency, resolveConcurrency } from './concurrency'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe('mapWithConcurrency', () => {
  it('同時に動かす数を超えず、結果は元の順で返す', async () => {
    let running = 0
    let peak = 0
    const results = await mapWithConcurrency([30, 5, 20, 1, 10], 2, async (ms, index) => {
      running++
      peak = Math.max(peak, running)
      await wait(ms)
      running--
      return `${index}:${ms}`
    })
    expect(peak).toBe(2)
    expect(results).toEqual([
      { ok: true, value: '0:30' },
      { ok: true, value: '1:5' },
      { ok: true, value: '2:20' },
      { ok: true, value: '3:1' },
      { ok: true, value: '4:10' }
    ])
  })

  it('1 件が失敗しても、ほかは最後まで動かし、失敗はその位置に返す', async () => {
    const done: number[] = []
    const results = await mapWithConcurrency([1, 2, 3], 3, async (n) => {
      if (n === 2) throw new Error('だめ')
      await wait(5)
      done.push(n)
      return n
    })
    expect(done.sort()).toEqual([1, 3])
    expect(results[0]).toEqual({ ok: true, value: 1 })
    expect(results[1]).toMatchObject({ ok: false })
    expect((results[1] as { ok: false; error: unknown }).error).toBeInstanceOf(Error)
    expect(results[2]).toEqual({ ok: true, value: 3 })
  })

  it('同時数 1 なら順番に動く', async () => {
    const order: string[] = []
    await mapWithConcurrency(['a', 'b', 'c'], 1, async (s) => {
      order.push(`start ${s}`)
      await wait(2)
      order.push(`end ${s}`)
    })
    expect(order).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c'])
  })

  it('空の一覧は空を返す', async () => {
    expect(await mapWithConcurrency([], 4, async () => 1)).toEqual([])
  })
})

describe('resolveConcurrency', () => {
  it('引数 > 環境変数 > 既定 の順に使う', () => {
    expect(resolveConcurrency({ cli: '3', env: '2', fallback: 4 })).toBe(3)
    expect(resolveConcurrency({ env: '2', fallback: 4 })).toBe(2)
    expect(resolveConcurrency({ fallback: 4 })).toBe(4)
  })

  it('空の値は指定なしとして扱う', () => {
    expect(resolveConcurrency({ cli: '', env: '', fallback: 4 })).toBe(4)
  })

  it('1 以上の整数でなければエラーにし、どこの値か示す', () => {
    expect(() => resolveConcurrency({ cli: '0', fallback: 4 })).toThrow('--concurrency')
    expect(() =>
      resolveConcurrency({ env: 'abc', envName: 'GUIDE_CONCURRENCY', fallback: 4 })
    ).toThrow('GUIDE_CONCURRENCY')
    expect(() => resolveConcurrency({ cli: '1.5', fallback: 4 })).toThrow()
  })
})

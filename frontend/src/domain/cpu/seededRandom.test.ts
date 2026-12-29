import { describe, expect, it } from 'vitest'
import { seededRandom } from './seededRandom'

const take = (random: () => number, count: number) => Array.from({ length: count }, random)

describe('SEED から作る乱数', () => {
  it('同じ SEED と手数なら、いつも同じ列になる', () => {
    // 値が変わると、前の版で始めた対局を確かめられなくなる。変えるときは版を分ける
    expect(take(seededRandom('0123456789abcdef', 7), 3)).toMatchInlineSnapshot(`
      [
        0.5951560789253563,
        0.8791047818958759,
        0.10513080796226859,
      ]
    `)
  })

  it('SEED か手数が違えば、違う列になる', () => {
    const firsts = [
      ...Array.from({ length: 300 }, (_, ply) => seededRandom('a', ply)()),
      ...Array.from({ length: 300 }, (_, ply) => seededRandom('b', ply)()),
      seededRandom('a1', 0)(),
      seededRandom('a', 10)()
    ]
    // 最後の 1 つだけが、('a', 10) の 2 度目
    expect(new Set(firsts).size).toBe(601)
  })

  it('0 以上 1 未満に、かたよらずに散らばる', () => {
    const values = Array.from({ length: 2000 }, (_, ply) =>
      take(seededRandom('seed', ply), 5)
    ).flat()
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...values)).toBeLessThan(1)
    const counts = Array.from<number>({ length: 10 }).fill(0)
    for (const value of values) counts[Math.floor(value * 10)] += 1
    for (const count of counts) expect(Math.abs(count - 1000)).toBeLessThan(150)
  })
})

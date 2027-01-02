import { describe, expect, it } from 'vitest'
import { HELPERS } from '../helper/helpers'
import type { HelperTalk } from '../helper/types'
import { NARU_HELLO, NARU_TALKS } from './talks'

const textsOf = ({ greeting, points }: HelperTalk) => [greeting, ...points].map(({ text }) => text)

describe('ナルのせりふ', () => {
  it('ほかの案内役と同じ文を使わない', () => {
    const others = Object.values(HELPERS).flatMap(({ hello, talks }) => [
      hello.text,
      ...Object.values(talks).flatMap(textsOf)
    ])
    const own = [NARU_HELLO.text, ...Object.values(NARU_TALKS).flatMap(textsOf)]
    expect(own.filter((text) => others.includes(text))).toEqual([])
  })

  it('一人称は「わたし」にそろえる', () => {
    const own = [NARU_HELLO.text, ...Object.values(NARU_TALKS).flatMap(textsOf)]
    expect(own.filter((text) => /私|あたし|ぼく|僕/.test(text))).toEqual([])
    expect(own.filter((text) => text.includes('わたし')).length).toBeGreaterThan(0)
  })

  it('口ぐせは、1 つの図に 1 回まで。続く図には入れない', () => {
    const counts = Object.values(NARU_TALKS).map(
      (talk) => textsOf(talk).join('').split('なるほどですね').length - 1
    )
    expect(Math.max(...counts)).toBe(1)
    expect(counts.filter((count, i) => count > 0 && counts[i + 1] > 0)).toEqual([])
    const total = counts.reduce((sum, count) => sum + count, 0)
    expect(total).toBeGreaterThanOrEqual(5)
    expect(total).toBeLessThanOrEqual(9)
  })
})

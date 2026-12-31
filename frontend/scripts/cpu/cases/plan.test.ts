import { describe, expect, it } from 'vitest'
import { availableStyles } from '../../../src/domain/cpu/style'
import { evaluateCase } from './evaluate'
import { planJobs, remainingMs, shareOf } from './plan'
import { playCase } from './playCase'
import { reportText } from './report'
import { findSuites, parseLevels, SUITES, withinLevels } from './suites'

describe('テストケースの定義', () => {
  it('id は重ならず、ファイルの名前に使える', () => {
    const ids = SUITES.flatMap((s) => s.cases.map((c) => `${s.id}_${c.id}`))
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[\w-]+$/)
  })

  it('局数は偶数で、並びの id はケースにある', () => {
    for (const { cases, descending = [] } of SUITES) {
      for (const { games } of cases) expect(games % 2).toBe(0)
      for (const id of descending.flat()) expect(cases.map((c) => c.id)).toContain(id)
    }
  })

  it('クセは平手で使えるものだけ', () => {
    for (const { conditions } of findSuites(['style'])[0].cases) {
      expect(availableStyles(null, 'sente')).toContain(conditions.styleA)
    }
  })

  it('単純な強さは、段階 10〜20 の総当たりと、段階 21 からの隣どうし', () => {
    const { cases } = findSuites(['strength'])[0]
    expect(cases).toHaveLength(55 + 3)
    expect(cases.slice(55).map(({ id, games }) => [id, games])).toEqual([
      ['deep-2000000-deep-1000000', 60],
      ['deep-4000000-deep-2000000', 60],
      ['deep-8000000-deep-4000000', 60]
    ])
  })

  it('段階の範囲を自由に選べる。端の段階だけを共有すれば、同じ組は重ならない', () => {
    const idsIn = (text: string) =>
      withinLevels(findSuites(['strength']), parseLevels(text))[0].cases.map((c) => c.id)
    const parts = [idsIn('11-14'), idsIn('14-17'), idsIn('17-20')]
    expect(parts.map((ids) => ids.length)).toEqual([6, 6, 6])
    expect(new Set(parts.flat()).size).toBe(18)
    expect(idsIn('11-14, 17-20')).toHaveLength(12)
    expect(idsIn('11-13,12-14')).toHaveLength(5)
    expect(idsIn('')).toEqual(findSuites(['strength'])[0].cases.map((c) => c.id))
  })

  it('段階の範囲は、ほかの目的には影響しない', () => {
    const suites = findSuites(['levels', 'style'])
    expect(withinLevels(suites, parseLevels('11-14'))).toEqual(suites)
  })

  it('読めない範囲と、ない段階は断る', () => {
    for (const text of ['11', '14-11', '11-14-17', 'a-b']) {
      expect(() => parseLevels(text)).toThrow('11-14')
    }
    expect(() => withinLevels(findSuites(['strength']), [[19, 99]])).toThrow('ない段階: 99')
  })

  it('知らない目的は、使える名前を示して断る', () => {
    expect(() => findSuites(['x'])).toThrow('levels')
  })
})

describe('planJobs', () => {
  const suites = findSuites(['levels', 'style'])

  it('分けた対局の合計は、決めた局数と同じ。種は重ならない', () => {
    const jobs = planJobs(suites)
    const games = jobs.reduce((total, job) => total + job.pairs * 2, 0)
    expect(games).toBe(suites.flatMap((s) => s.cases).reduce((total, c) => total + c.games, 0))
    expect(new Set(jobs.map((job) => job.seed)).size).toBe(jobs.length)
  })

  it('局数を増やしても、前の対局は同じまま残る', () => {
    const key = (job: ReturnType<typeof planJobs>[number]) =>
      `${job.test.id}/${job.index}/${job.seed}`
    const more = new Set(planJobs(suites, 2).map(key))
    for (const job of planJobs(suites)) expect(more).toContain(key(job))
  })

  it('何回目かを変えると、すべて違う対局になる。1 回目は省略したときと同じ', () => {
    const seeds = (round?: number) => planJobs(suites, 1, round).map((job) => job.seed)
    expect(seeds(1)).toEqual(seeds())
    expect(new Set([...seeds(1), ...seeds(2), ...seeds(3)]).size).toBe(seeds().length * 3)
  })

  it.each([2, 3, 4, 7, 9])(
    '%i 台で手分けすると、重なりも漏れもなく、ケースごとの数もほぼ同じ',
    (total) => {
      const jobs = planJobs(suites)
      const parts = Array.from({ length: total }, (_, i) => shareOf(jobs, i + 1, total))
      expect(parts.flat()).toHaveLength(jobs.length)
      expect(new Set(parts.flat()).size).toBe(jobs.length)
      for (const test of suites.flatMap((s) => s.cases)) {
        const counts = parts.map((part) => part.filter((job) => job.test === test).length)
        expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
      }
    }
  )

  it('残りの時間は、同じケースの実績から見積もる', () => {
    const jobs = planJobs(findSuites(['levels']), 0.04)
    const [first, ...rest] = jobs
    expect(remainingMs(new Map([[first, { ms: 1000 }]]), rest, 2)).toBeNull()
    const done = new Map(jobs.map((job) => [job, { ms: 1000 * job.pairs }]))
    expect(remainingMs(done, jobs, 2)).toBe(500 * jobs.reduce((n, job) => n + job.pairs, 0))
  })
})

describe('playCase', () => {
  it('段階と、遠くまで読む候補を対局させられる', () => {
    const [outcome] = playCase({ a: 'deep-300', b: 1 }, 1, 1)
    expect(outcome.end).not.toBe('error')
    expect(outcome.winner).toBe('a')
  })

  it('候補には持ち時間を付けられない', () => {
    const time = { mainSeconds: 60, byoyomiSeconds: 0 }
    expect(playCase({ a: 'deep-300', b: 1, time }, 1, 1)[0]).toMatchObject({ end: 'error' })
  })

  it('同じ種なら同じ結果になり、駒落ち・持ち時間・クセを付けて最後まで指せる', () => {
    const outline = (seed: number) =>
      playCase({ a: 1, b: 1 }, 1, seed).map(({ winner, end, plies }) => [winner, end, plies])
    expect(outline(1)).toEqual(outline(1))
    const all = [
      ...playCase({ a: 1, b: 1, handicap: 'ten' }, 1, 1),
      ...playCase({ a: 1, b: 1, time: { mainSeconds: 300, byoyomiSeconds: 0 } }, 1, 1),
      ...playCase({ a: 1, b: 1, styleA: 'bougin' }, 1, 1)
    ]
    expect(all).toHaveLength(6)
    expect(all.every(({ end }) => end !== 'error')).toBe(true)
  }, 60_000)

  it('時間が足りなければ、時間切れの負けになる', () => {
    const time = { mainSeconds: 2, byoyomiSeconds: 0 }
    const outcomes = playCase({ a: 1, b: 1, time, timeFor: 'a' }, 1, 1)
    expect(outcomes.map(({ winner, end }) => [winner, end])).toEqual([
      ['b', 'timeout'],
      ['b', 'timeout']
    ])
  }, 60_000)
})

describe('reportText', () => {
  it('目的・前提・基準・判定を並べ、終わっていないケースは出さない', () => {
    const [suite] = findSuites(['time'])
    const test = suite.cases.find((c) => c.id === '7-sudden5')!
    const outcome = { winner: 'a', end: 'timeout', plies: 80, slowestMs: { a: 1, b: 2 } } as const
    const text = reportText([{ suite, results: [evaluateCase(test, [outcome])] }], '説明')
    expect(text).toContain(suite.purpose)
    expect(text).toContain('| 段階7・5分切れ負け | 時間切れなし |')
    expect(text).toContain('1 / 20 | 時間切れ 1 |')
    expect(text).toContain('❌ 不合格')
    expect(text).not.toContain('段階8')
  })
})

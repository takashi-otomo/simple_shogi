import { describe, expect, it } from 'vitest'
import type { MatchStats } from './match'
import { mergeStats, parseMatchups, planChunks, remainingMs } from './matchPlan'

const stats = (over: Partial<MatchStats> = {}): MatchStats => ({
  games: 4,
  points: 3,
  draws: 1,
  plies: 400,
  slowest: { a: 10, b: 20 },
  thinkingMs: { a: 100, b: 200 },
  moves: { a: 50, b: 50 },
  ...over
})

describe('parseMatchups', () => {
  it('「上:下」の並びを読む', () => {
    expect(parseMatchups(['10:9', '8:7'])).toEqual([
      { a: 10, b: 9 },
      { a: 8, b: 7 }
    ])
  })
  it.each(['11:9', '0:1', '10', 'a:b', '10:9:8'])('段階でない %s は受け付けない', (text) => {
    expect(() => parseMatchups([text])).toThrow(text)
  })
})

describe('planChunks', () => {
  const matchups = parseMatchups(['10:9', '8:7'])

  it('対局の組を小さく分け、どの組み合わせも最初の分から順に進める', () => {
    const chunks = planChunks(matchups, 5, 1)
    expect(chunks.map((c) => [c.a, c.index, c.pairs])).toEqual([
      [10, 0, 2],
      [8, 0, 2],
      [10, 1, 2],
      [8, 1, 2],
      [10, 2, 1],
      [8, 2, 1]
    ])
  })

  it('同じ組み合わせの中で、乱数の種が重ならない', () => {
    const seeds = [1, 2].flatMap((seed) => planChunks([matchups[0]], 200, seed).map((c) => c.seed))
    expect(new Set(seeds).size).toBe(seeds.length)
  })

  it('局数を増やしても、前に終えた分の名前と種は変わらない', () => {
    const before = planChunks(matchups, 4, 1)
    expect(planChunks(matchups, 10, 1)).toEqual(expect.arrayContaining(before))
  })
})

describe('mergeStats', () => {
  it('数は足し、最大の時間は大きいほうを採る', () => {
    expect(mergeStats([stats(), stats({ points: 1, slowest: { a: 30, b: 5 } })])).toEqual({
      games: 8,
      points: 4,
      draws: 2,
      plies: 800,
      slowest: { a: 30, b: 20 },
      thinkingMs: { a: 200, b: 400 },
      moves: { a: 100, b: 100 }
    })
  })
})

describe('remainingMs', () => {
  const [ten, eight] = planChunks(parseMatchups(['10:9', '8:7']), 2, 1)

  it('組み合わせごとの 1 組の時間から、残りの時間を見積もる', () => {
    const done = [
      { chunk: ten, ms: 8000 },
      { chunk: eight, ms: 2000 }
    ]
    const rest = planChunks(parseMatchups(['10:9', '8:7']), 4, 1).slice(2)
    expect(remainingMs(done, rest, 2)).toBe(5000)
  })

  it('まだ 1 つも終わっていない組み合わせがあれば、見積もらない', () => {
    expect(remainingMs([{ chunk: ten, ms: 8000 }], [eight], 2)).toBeNull()
  })
})

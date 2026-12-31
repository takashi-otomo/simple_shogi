import { describe, expect, it } from 'vitest'
import { createInitialPosition } from '../shogi/board'
import { chooseMove } from './chooseMove'
import { ALL_LEVELS, CPU_LEVELS, HIGHER_LEVELS, longThinkingOf, thinkingOf } from './levels'
import { listLegalMoves } from './legalMoves'

describe('難易度', () => {
  it('20 段階ある', () => {
    expect(CPU_LEVELS).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
  })

  it('ストーリーの 20 段階の先に、21〜23 がある', () => {
    expect(HIGHER_LEVELS).toEqual([21, 22, 23])
    expect(ALL_LEVELS).toEqual([...CPU_LEVELS, ...HIGHER_LEVELS])
  })

  it('最後の相手の 24 は、いちばん強い 23 と同じ考え方で指す', () => {
    expect(thinkingOf(24)).toEqual(thinkingOf(23))
  })

  it.each(CPU_LEVELS)(
    '段階 %i は、初期局面で合法手を指す',
    (level) => {
      const position = createInitialPosition()
      const move = chooseMove(position, () => 0.5, thinkingOf(level))
      expect(listLegalMoves(position)).toContainEqual(move)
    },
    30_000
  )

  it('わざと損をする幅は、説明のとおりの駒までにする', () => {
    // 駒をただで取られると、自分の点が減って相手の持ち駒が増える: 角 1,650、金 1,130、銀 1,030、桂 720
    const { noise: level3 = 0 } = thinkingOf(3)
    expect(level3).toBeGreaterThan(1130)
    expect(level3).toBeLessThan(1650)
    const { noise: level4 = 0 } = thinkingOf(4)
    expect(level4).toBeGreaterThan(720)
    expect(level4).toBeLessThan(1030)
  })

  it('段階 11 からは遠くまで読む探索を使い、調べる局面の数を約 2 倍ずつ増やす', () => {
    expect(ALL_LEVELS.filter((level) => thinkingOf(level).deep)).toEqual(ALL_LEVELS.slice(10))
    const nodes = ALL_LEVELS.slice(10).map((level) => thinkingOf(level).maxNodes!)
    expect(nodes[0]).toBe(2_000)
    expect(nodes.at(-1)).toBe(8_000_000)
    nodes.slice(1).forEach((next, i) => expect(next / nodes[i]).toBeCloseTo(2, 0))
  })

  it('段階 11 からは、時間が余っていても読み方を変えない', () => {
    expect(longThinkingOf(10)).not.toEqual(thinkingOf(10))
    for (const level of ALL_LEVELS.slice(10))
      expect(longThinkingOf(level)).toEqual(thinkingOf(level))
  })

  // 段階 11 からは探索が違うので、局面の数は段階 10 までと比べられない
  it.each([
    ['1〜10', CPU_LEVELS.slice(0, 10)],
    ['11〜23', ALL_LEVELS.slice(10)]
  ])('段階 %s の中では、上がるほど読む手数と調べる局面の数は減らない', (_, levels) => {
    const settings = levels.map(thinkingOf)
    settings.slice(1).forEach((next, i) => {
      expect(next.depth).toBeGreaterThanOrEqual(settings[i].depth)
      expect(next.maxNodes ?? 0).toBeGreaterThanOrEqual(settings[i].maxNodes ?? 0)
    })
  })
})

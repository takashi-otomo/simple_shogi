import { describe, expect, it } from 'vitest'
import { ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS, TSUME_PROBLEMS } from '../domain/tsume/problems'
import { solvedSteps, TSUME_COUNTS } from './tsumeReach'

const ids = (problems: readonly { id: string }[]) => problems.map(({ id }) => id)

describe('詰将棋の段', () => {
  it('解いていなければ空。知らない問題と、同じ問題の重なりは数えない', () => {
    expect(solvedSteps([])).toEqual([])
    expect(solvedSteps(['なし'])).toEqual([])
    const [id] = ids(ONE_MOVE_PROBLEMS)
    expect(solvedSteps(Array(10).fill(id))).toEqual(['n1', 'm1-any'])
  })

  it('解いた数と、手数ごとの 1 問以上・全問を並べる', () => {
    expect(solvedSteps(ids(ONE_MOVE_PROBLEMS).slice(0, 10))).toEqual(['n1', 'n10', 'm1-any'])
    const solved = [...ids(ONE_MOVE_PROBLEMS), ...ids(THREE_MOVE_PROBLEMS).slice(0, 1)]
    expect(solvedSteps(solved)).toEqual(['n1', 'n10', 'n30', 'm1-any', 'm1-all', 'm3-any'])
  })

  it('すべて解くと、全部の段に届く', () => {
    expect(TSUME_COUNTS).toEqual([1, 10, 30, 100, 220])
    const steps = solvedSteps(ids(TSUME_PROBLEMS))
    expect(steps).toHaveLength(5 + 7 * 2)
    expect(steps).toEqual(expect.arrayContaining(['n220', 'm13-all']))
  })
})

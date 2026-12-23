import { describe, expect, it } from 'vitest'
import { filterProblems, groupByMoves, type TsumeProblemFilter } from './problemFilter'
import { ONE_MOVE_PROBLEMS, THREE_MOVE_PROBLEMS, TSUME_PROBLEMS } from './problems'

/** 手で選んだ 10 問（1 手詰と 3 手詰の、それぞれ初めの 5 問） */
const TEN = [...ONE_MOVE_PROBLEMS.slice(0, 5), ...THREE_MOVE_PROBLEMS.slice(0, 5)]

const ids = (filter: TsumeProblemFilter) => filterProblems(TEN, filter).map(({ id }) => id)

describe('filterProblems', () => {
  it('何も選ばなければ、すべての問題', () => {
    expect(filterProblems(TSUME_PROBLEMS, { moves: null, level: null })).toEqual(TSUME_PROBLEMS)
  })

  it('手数だけで絞り込む', () => {
    expect(filterProblems(TSUME_PROBLEMS, { moves: 1, level: null })).toEqual(ONE_MOVE_PROBLEMS)
    expect(filterProblems(TSUME_PROBLEMS, { moves: 3, level: null })).toEqual(THREE_MOVE_PROBLEMS)
  })

  it('難易度だけで絞り込むと、手数の違う問題も並ぶ', () => {
    expect(ids({ moves: null, level: 2 })).toEqual(['one-move-04', 'one-move-05', 'three-move-01'])
  })

  it('両方で絞り込む。当てはまらなければ空', () => {
    expect(ids({ moves: 3, level: 2 })).toEqual(['three-move-01'])
    expect(ids({ moves: 1, level: 4 })).toEqual([])
  })
})

describe('groupByMoves', () => {
  it('手数ごとに、元の順のまま分ける', () => {
    expect(groupByMoves(TEN)).toEqual([
      { moves: 1, problems: TEN.slice(0, 5) },
      { moves: 3, problems: TEN.slice(5) }
    ])
  })
})

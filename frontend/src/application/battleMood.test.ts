import { describe, expect, it } from 'vitest'
import { MATE_SCORE } from '../domain/cpu/search'
import { afterCpuMove, CALM, type BattleMood, type CpuMoveOutcome } from './battleMood'

const move = (last: BattleMood, outcome: Partial<CpuMoveOutcome>) =>
  afterCpuMove(last, { score: 0, wasInCheck: false, givesCheck: false, ply: 20, ...outcome })

describe('afterCpuMove', () => {
  it('小さな差では表情を変えず、大きな差で変える', () => {
    expect(move(CALM, { score: 500 }).mood).toBe('neutral')
    expect(move(CALM, { score: 600 }).mood).toBe('fun')
    expect(move(CALM, { score: -500 }).mood).toBe('neutral')
    expect(move(CALM, { score: -600 }).mood).toBe('sorrow')
  })

  it('変えた表情は、差が十分に縮まるまで戻さない', () => {
    const fun = move(CALM, { score: 700 })
    expect(move(fun, { score: 400 }).mood).toBe('fun')
    expect(move(fun, { score: 200 }).mood).toBe('neutral')
    const sorrow = move(CALM, { score: -700 })
    expect(move(sorrow, { score: -400 }).mood).toBe('sorrow')
    expect(move(sorrow, { score: -200 }).mood).toBe('neutral')
  })

  it('王手を受けた後は気合いの顔、詰みを見つけたら喜ぶ', () => {
    expect(move(CALM, { score: -700, wasInCheck: true }).mood).toBe('anger')
    expect(move(CALM, { score: MATE_SCORE - 3, wasInCheck: true }).mood).toBe('joy')
  })

  it('点が分からなければ、表情を変えない', () => {
    const fun = move(CALM, { score: 700 })
    expect(move(fun, { score: null }).mood).toBe('fun')
  })

  it('詰み・大きな優勢・王手の順に、1 つだけカットインを出す', () => {
    expect(move(CALM, {}).cue).toBeNull()
    expect(move(CALM, { givesCheck: true }).cue?.kind).toBe('check')
    expect(move(CALM, { givesCheck: true, score: 1000 }).cue?.kind).toBe('decisive')
    expect(move(CALM, { givesCheck: true, score: MATE_SCORE - 3 }).cue?.kind).toBe('mate')
  })

  it('続けて出さない。詰みだけは待たない', () => {
    const first = move(CALM, { givesCheck: true, ply: 20 })
    const next = move(first, { givesCheck: true, ply: 22 })
    expect(next.cue).toBeNull()
    expect(move(next, { givesCheck: true, ply: 28 }).cue?.kind).toBe('check')
    expect(move(next, { score: MATE_SCORE - 3, ply: 24 }).cue?.kind).toBe('mate')
  })

  it('1 局に、王手は 2 回、ほかは 1 回、合わせて 3 回まで', () => {
    let state = CALM
    const kinds = [20, 30, 40, 50, 60, 70].map((ply) => {
      state = move(state, { givesCheck: true, score: ply < 50 ? 0 : 1200, ply })
      return state.cue?.kind ?? null
    })
    expect(kinds).toEqual(['check', 'check', null, 'decisive', null, null])
    expect(move(state, { score: MATE_SCORE - 3, ply: 90 }).cue).toBeNull()
  })
})

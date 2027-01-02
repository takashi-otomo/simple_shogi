import { describe, expect, it } from 'vitest'
import type { CpuCharacter } from '../cpu/character'
import { STORIES } from '../cpu/story'
import { NO_BEYOND_RECORD } from './beyond'
import { unlocksOf } from './unlocks'

const ids = ['komorebi', 'girls-school'] as const
const everyone = STORIES.komorebi.members.map(({ id }) => id)
const [first, second] = everyone
const unlocks = (progress: Partial<Parameters<typeof unlocksOf>[1]>) =>
  unlocksOf({ ids, stories: STORIES }, { wins: {}, badges: {}, beyonds: {}, ...progress })
const person = (level: number) => ({ id: `b${level}`, story: 'komorebi', level }) as CpuCharacter

describe('解放されたもの', () => {
  it('はじめは、何もない', () => {
    expect(unlocks({})).toEqual([])
    expect(unlocks({ wins: { komorebi: everyone.slice(1) } })).toEqual([])
  })

  it('全員に勝つと、そのストーリーの早指しと駒落ち', () => {
    expect(unlocks({ wins: { komorebi: everyone } })).toEqual([
      { id: 'unlock:komorebi:challenges', kind: 'challenges', story: 'komorebi' }
    ])
  })

  it('同じ人物に早指しと駒落ちのバッジがそろうと、達人', () => {
    const apart = { komorebi: { quick: [first], handicap: [second] } }
    const both = { komorebi: { quick: [first], handicap: [first] } }
    expect(unlocks({ badges: apart })).toEqual([])
    expect(unlocks({ badges: both })).toEqual([
      { id: 'unlock:komorebi:master', kind: 'master', story: 'komorebi' }
    ])
  })

  it('この先の相手は、現れた人ごとに 1 件', () => {
    const komorebi = { record: NO_BEYOND_RECORD, people: [person(21), person(22)] }
    expect(unlocks({ beyonds: { komorebi } })).toEqual([
      { id: 'unlock:komorebi:b21', kind: 'beyond', story: 'komorebi', level: 21 },
      { id: 'unlock:komorebi:b22', kind: 'beyond', story: 'komorebi', level: 22 }
    ])
  })

  it('いま選べないストーリーの分は出さない', () => {
    const wins = { komorebi: everyone }
    expect(
      unlocksOf({ ids: ['girls-school'], stories: STORIES }, { wins, badges: {}, beyonds: {} })
    ).toEqual([])
  })
})

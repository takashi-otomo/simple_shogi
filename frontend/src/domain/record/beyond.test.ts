import { describe, expect, it } from 'vitest'
import { isBeyondId } from '../cpu/character'
import { beyondChallenges, NO_BEYOND_RECORD, type BeyondRecord } from './beyond'

const having = (record: Partial<BeyondRecord>) => ({
  record: { ...NO_BEYOND_RECORD, ...record },
  people: []
})

describe('レベル 20 の先の相手', () => {
  it('番号は 21〜24 だけ', () => {
    expect(['b21', 'b24'].every(isBeyondId)).toBe(true)
    expect(['b20', 'b25', 'fuuta', 'random'].some(isBeyondId)).toBe(false)
  })

  it('平手で勝つまで、縛りには挑めない', () => {
    expect(beyondChallenges(having({}), 'b21')).toEqual([])
    expect(beyondChallenges(having({ beaten: ['b21'] }), 'b21')).toEqual(['quick', 'handicap'])
    expect(beyondChallenges(having({ beaten: ['b21'] }), 'b22')).toEqual([])
  })

  it('早指しと駒落ちがそろうと、達人に挑める', () => {
    const badges = { quick: ['b21'], handicap: ['b21'] }
    expect(beyondChallenges(having({ beaten: ['b21'], badges }), 'b21')).toContain('master')
  })

  it('最後の 1 人には、勝った後も縛りがない', () => {
    expect(beyondChallenges(having({ beaten: ['b24'] }), 'b24')).toEqual([])
  })
})

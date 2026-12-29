import { describe, expect, it } from 'vitest'
import { challengeHandicap } from '../cpu/challenge'
import { storyTerms } from './storyTerms'

describe('ストーリーの縛り', () => {
  it('駒落ちは、相手が弱いほど多く落とす', () => {
    const at = ([1, 5, 6, 10, 11, 15, 16, 20] as const).map(challengeHandicap)
    expect(at).toEqual(['four', 'four', 'two', 'two', 'rook', 'rook', 'bishop', 'bishop'])
  })

  it('普通は平手で時間制限なし、早指しは平手で 1 手 30 秒、駒落ちは時間制限なし', () => {
    const free = { mainSeconds: 0, byoyomiSeconds: 0 }
    expect(storyTerms(null, 8)).toEqual({ handicap: null, timeControl: free })
    expect(storyTerms('quick', 8)).toEqual({
      handicap: null,
      timeControl: { mainSeconds: 0, byoyomiSeconds: 30, considerationCount: 3 }
    })
    expect(storyTerms('handicap', 8)).toEqual({ handicap: 'two', timeControl: free })
  })
})

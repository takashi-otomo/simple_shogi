import { describe, expect, it } from 'vitest'
import { entranceScene, startScene, typing } from './scenes'

describe('演出の選び方', () => {
  it('対局の始めは、レベル 15 からは三連カット、それまでは左右の対決', () => {
    expect(startScene({ level: 14 }, true)).toBe('versus')
    expect(startScene({ level: 15 }, true)).toBe('triple')
    expect(startScene({ level: 20 }, false)).toBe('versus')
  })

  it('開いた相手は、レベル 15 からは振り向き、それまでは 3 つのどれか', () => {
    expect(entranceScene({ level: 15 }, true, 0, null)).toBe('turn')
    const picks = [0, 0.4, 0.99].map((random) => entranceScene({ level: 1 }, true, random, null))
    expect(picks).toEqual(['shadow', 'doors', 'koma'])
    expect(entranceScene({ level: 20 }, false, 0, null)).toBe('shadow')
  })

  it('直前と同じ登場は続けて選ばない', () => {
    for (const random of [0, 0.5, 0.99]) {
      expect(entranceScene({ level: 3 }, false, random, 'doors')).not.toBe('doors')
    }
  })
})

describe('口上の文字送り', () => {
  it('順に出し、句読点のあとは間を置く。「！？」の間では待たない', () => {
    const { chars, total } = typing('あ、い！？う')
    expect(chars.map(({ char }) => char).join('')).toBe('あ、い！？う')
    expect(chars.map(({ at }) => at)).toEqual([0, 58, 258, 316, 374, 754])
    expect(total).toBe(754 + 58 + 1500)
  })
})

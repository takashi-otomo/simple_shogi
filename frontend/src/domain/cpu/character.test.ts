import { describe, expect, it } from 'vitest'
import { availableCharacters, CPU_CHARACTER_IDS, CPU_PROFILES, characterOfStyle } from './character'
import { CPU_STYLES } from './style'

describe('CPU の人物', () => {
  it('本来の段階と、戦法か好きな手を持ち、段階の低い順に並ぶ', () => {
    expect(
      CPU_CHARACTER_IDS.map((id) => {
        const { level, style, taste } = CPU_PROFILES[id]
        return [id, level, style ?? taste]
      })
    ).toEqual([
      ['fuuta', 1, 'pawn'],
      ['nodoka', 1, 'capture'],
      ['kakurou', 2, 'bishop'],
      ['kurumi', 2, 'drop'],
      ['nao', 3, 'rook'],
      ['iara', 3, 'knight'],
      ['ginta', 4, 'bougin'],
      ['furiko', 4, 'shikenbisha'],
      ['yagura', 7, 'yagura'],
      ['kumakichi', 9, 'ibisha-anaguma']
    ])
  })

  it('どの戦法にも、指す人物がいる', () => {
    for (const style of CPU_STYLES) expect(CPU_PROFILES[characterOfStyle(style)].style).toBe(style)
  })

  it('駒落ちでは、得意の戦法や好きな手を指せる人物だけを選べる', () => {
    expect(availableCharacters(null, 'gote')).toEqual(CPU_CHARACTER_IDS)
    expect(availableCharacters('bishop', 'gote')).toEqual([
      'fuuta',
      'nodoka',
      'kurumi',
      'nao',
      'iara',
      'ginta',
      'furiko'
    ])
    expect(availableCharacters('ten', 'gote')).toEqual(['fuuta', 'nodoka', 'kurumi'])
    expect(availableCharacters('two', 'sente')).toEqual(CPU_CHARACTER_IDS)
  })
})

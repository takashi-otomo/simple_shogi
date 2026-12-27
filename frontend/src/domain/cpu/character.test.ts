import { describe, expect, it } from 'vitest'
import {
  availableCharacters,
  CPU_CHARACTER_IDS,
  CPU_PROFILES,
  characterOfStyle,
  decideStyle
} from './character'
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
      ['sylvie', 5, 'gangi'],
      ['mimi', 5, 'sangenbisha'],
      ['boan', 6, 'hayakurigin'],
      ['kaname', 6, 'mukaibisha'],
      ['yagura', 7, 'yagura'],
      ['daigo', 7, 'gokigen-nakabisha'],
      ['miharu', 8, 'migishikenbisha'],
      ['nadide', 8, 'kakukoukan-shikenbisha'],
      ['kumakichi', 9, 'ibisha-anaguma'],
      ['mujina', 9, 'shikenbisha-anaguma'],
      ['chiyo', 10, undefined]
    ])
  })

  it('千代は、使える戦法から 1 つを選ぶ。1 つもなければ、決まった戦法なしで指す', () => {
    expect(decideStyle('chiyo', ['gangi', 'yagura'], () => 0)).toBe('gangi')
    expect(decideStyle('chiyo', ['gangi', 'yagura'], () => 0.99)).toBe('yagura')
    expect(decideStyle('chiyo', [], () => 0)).toBeNull()
    expect(decideStyle('ginta', ['gangi'], () => 0)).toBe('bougin')
    expect(availableCharacters('ten', 'gote')).toContain('chiyo')
  })

  it('どの戦法にも、指す人物がいる', () => {
    for (const style of CPU_STYLES) expect(CPU_PROFILES[characterOfStyle(style)].style).toBe(style)
  })

  it('駒落ちでは、得意の戦法や好きな手を指せる人物だけを選べる', () => {
    expect(availableCharacters(null, 'gote')).toEqual(CPU_CHARACTER_IDS)
    const withoutBishop = availableCharacters('bishop', 'gote')
    expect(CPU_CHARACTER_IDS.filter((id) => !withoutBishop.includes(id))).toEqual([
      'kakurou',
      'kaname',
      'yagura',
      'nadide',
      'kumakichi'
    ])
    expect(availableCharacters('ten', 'gote')).toEqual(['fuuta', 'nodoka', 'kurumi', 'chiyo'])
    expect(availableCharacters('two', 'sente')).toEqual(CPU_CHARACTER_IDS)
  })
})

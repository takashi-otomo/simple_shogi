import { describe, expect, it } from 'vitest'
import { availableCharacters, decideStyle } from './character'
import { KOMOREBI_MEMBERS, komorebiMember } from './stories/komorebi'
import { CPU_STYLES } from './style'
import type { Handicap } from '../shogi/handicap'
import type { Player } from '../shogi/types'

const ids = KOMOREBI_MEMBERS.map(({ id }) => id)
const available = (handicap: Handicap | null, player: Player) =>
  availableCharacters(KOMOREBI_MEMBERS, handicap, player).map(({ id }) => id)

describe('CPU の人物', () => {
  it('本来のレベルと、戦法か好きな手を持ち、レベルの低い順に並ぶ', () => {
    expect(
      KOMOREBI_MEMBERS.map(({ id, level, style, taste }) => [id, level, style ?? taste])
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
    expect(decideStyle(komorebiMember('chiyo'), ['gangi', 'yagura'], () => 0)).toBe('gangi')
    expect(decideStyle(komorebiMember('chiyo'), ['gangi', 'yagura'], () => 0.99)).toBe('yagura')
    expect(decideStyle(komorebiMember('chiyo'), [], () => 0)).toBeNull()
    expect(decideStyle(komorebiMember('ginta'), ['gangi'], () => 0)).toBe('bougin')
    expect(available('ten', 'gote')).toContain('chiyo')
  })

  it('どの戦法にも、指す人物がいる', () => {
    expect(KOMOREBI_MEMBERS.flatMap(({ style }) => style ?? []).sort()).toEqual(
      [...CPU_STYLES].sort()
    )
  })

  it('駒落ちでは、得意の戦法や好きな手を指せる人物だけを選べる', () => {
    expect(available(null, 'gote')).toEqual(ids)
    const withoutBishop = available('bishop', 'gote')
    expect(ids.filter((id) => !withoutBishop.includes(id))).toEqual([
      'kakurou',
      'kaname',
      'yagura',
      'nadide',
      'kumakichi'
    ])
    expect(available('ten', 'gote')).toEqual(['fuuta', 'nodoka', 'kurumi', 'chiyo'])
    expect(available('two', 'sente')).toEqual(ids)
  })
})

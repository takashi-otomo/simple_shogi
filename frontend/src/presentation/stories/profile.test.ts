import { describe, expect, it } from 'vitest'
import { KOMOREBI_MEMBERS } from '../../domain/cpu/stories/komorebi'
import { GIRLS_SCHOOL_MEMBERS } from '../../domain/cpu/stories/girlsSchool'
import { GIRLS_SCHOOL_PROFILES } from './girlsSchoolProfiles'
import { KOMOREBI_TEXT } from './komorebi'
import { KOMOREBI_PROFILES } from './komorebiProfiles'
import { hideNames, relationsOf, type CharacterProfile } from './profile'
import type { CharacterText } from './types'

const { relations } = KOMOREBI_PROFILES
const characters: Readonly<Record<string, CharacterProfile>> = KOMOREBI_PROFILES.characters
const ids = KOMOREBI_MEMBERS.map(({ id }) => id)
const texts: Readonly<Record<string, CharacterText>> = KOMOREBI_TEXT.characters
const nameOf = (id: string) => texts[id].name

describe('hideNames', () => {
  it('長い名前から先に、すべて替える', () => {
    expect(hideNames('ヤグラ先生とヤグラ、ギンタ', ['ヤグラ', 'ヤグラ先生'])).toBe(
      '？？？と？？？、ギンタ'
    )
  })
})

describe('relationsOf', () => {
  it('どちらの側から見ても、相手が分かる', () => {
    const list = [{ label: '姉と弟', from: 'nao', to: ['kakurou'] }]
    expect(relationsOf(list, 'nao')).toEqual([{ label: '姉と弟', others: ['kakurou'] }])
    expect(relationsOf(list, 'kakurou')).toEqual([{ label: '姉と弟', others: ['nao'] }])
    expect(relationsOf(list, 'fuuta')).toEqual([])
  })

  it('3 人の仲間は、だれから見ても残りの 2 人とつながる', () => {
    const list = [{ label: '仲良し', from: 'a', to: ['b', 'c'], mutual: true as const }]
    expect(relationsOf(list, 'a')).toEqual([{ label: '仲良し', others: ['b', 'c'] }])
    expect(relationsOf(list, 'b')).toEqual([{ label: '仲良し', others: ['a', 'c'] }])
  })
})

describe('こもれび町の紹介', () => {
  it('アプリにいる全員の分がある', () => {
    expect(Object.keys(characters).sort()).toEqual([...ids].sort())
  })

  it('つながりは、いる人どうしだけで、なぞは載せない', () => {
    for (const { label, from, to } of relations) {
      expect(label).not.toContain('なぞ')
      for (const id of [from, ...to]) expect(ids).toContain(id)
    }
  })

  it('ナディデの年齢は「ひみつ」にする', () => {
    expect(characters.nadide.age).toBe('ひみつ')
  })

  it('文書の書き方の記号を残さない', () => {
    expect(JSON.stringify(KOMOREBI_PROFILES)).not.toMatch(/\*\*|\]\(|<br>|`/)
  })

  // 名前が、ほかの言葉の一部と重なると、紹介の文が虫食いになる
  it('ほかの人の名前が出てくるのは、分かっている所だけ', () => {
    const found = ids.flatMap((id) => {
      const text = Object.values(characters[id]).slice(2).join('\n')
      return ids
        .filter((other) => other !== id && text.includes(nameOf(other)))
        .map((o) => `${id}:${o}`)
    })
    expect(found.sort()).toEqual(['fuuta:chiyo', 'yagura:chiyo'])
  })
})

describe('文化祭の紹介', () => {
  const members = GIRLS_SCHOOL_MEMBERS.map(({ id }) => id)
  const profiles: Readonly<Record<string, CharacterProfile>> = GIRLS_SCHOOL_PROFILES.characters

  it('アプリにいる全員の分があり、文書の書き方の記号も、なぞの関係も残さない', () => {
    expect(Object.keys(profiles).sort()).toEqual([...members].sort())
    expect(JSON.stringify(GIRLS_SCHOOL_PROFILES)).not.toMatch(/\*\*|\]\(|<br>|`|なぞ|秘密/)
    for (const { from, to } of GIRLS_SCHOOL_PROFILES.relations)
      for (const id of [from, ...to]) expect(members).toContain(id)
  })

  // 伏せ字にしないので、ほかの人の名前を書くと、開いていない相手が分かってしまう
  it('紹介の文に、ほかの人の名前を書かない', () => {
    // 名前と同じ並びが、ふつうの言葉に出る所（「対局のあと」「プリント」「人の顔はなかなか」）
    const plain = /のあ[とるいんた]|、のあ|プリント|はなかなか/g
    const found = members.flatMap((id) => {
      const text = Object.values(profiles[id]).slice(2).join('\n').replace(plain, '')
      return members
        .filter((other) => other !== id)
        .flatMap((other) => profiles[other].fullName.split(/[ ・]/))
        .filter((name) => text.includes(name))
        .map((name) => `${id}:${name}`)
    })
    expect(found).toEqual([])
  })
})

import { describe, expect, it } from 'vitest'
import { STORIES, STORY_IDS } from '../../src/domain/cpu/story'
import { characterText } from '../../src/presentation/cpuCharacters'
import { NARU_FULL_NAME, NARU_NAME } from '../../src/guide/fullbody/talks'
import {
  DEVIL_FULL_NAME,
  DEVIL_NAME,
  WITCH_FULL_NAME,
  WITCH_NAME
} from '../../src/guide/three/names'
import { storyProfiles } from '../../src/presentation/stories/profiles'
import { checkNames, NAME_CHECKS, type NameCheck } from './check-names'

const check = (over: Partial<NameCheck> = {}): NameCheck => ({
  fullName: '青木 あお',
  callName: 'あお',
  checkedOn: '2026-12-30',
  sources: ['web', 'encyclopedia', 'trademark'],
  result: 'none',
  ...over
})
const ao = [{ id: 'ao', name: 'あお' }]

describe('checkNames', () => {
  it('調べ終わっていれば、直す所はない', () => {
    expect(checkNames(ao, { ao: check() })).toEqual([])
  })

  it('記録のない人物を見つける', () => {
    expect(checkNames(ao, {})).toEqual(['ao: 名前を調べた記録がない'])
  })

  it('調べたあとに名前を変えた人物を見つける', () => {
    expect(checkNames(ao, { ao: check({ callName: 'あか' }) }).join()).toContain(
      '調べた名前（あか）と、いまの名前（あお）が違う'
    )
  })

  it('名字だけを変えた人物も見つける', () => {
    const [character] = ao
    const renamed = [{ ...character, fullName: '赤木 あお' }]
    expect(checkNames(renamed, { ao: check() })).toEqual([
      'ao: 調べた名前（青木 あお）と、いまの名前（赤木 あお）が違う。調べ直す'
    ])
  })

  it('調べていない所を見つける', () => {
    expect(checkNames(ao, { ao: check({ sources: ['web'] }) })).toEqual([
      'ao: まだ調べていない所がある（encyclopedia・trademark）'
    ])
  })

  it('重なりがあるのに、利用者の決定がない人物を止める', () => {
    const found = check({ result: 'found' })
    expect(checkNames(ao, { ao: found }).join()).toContain('利用者の決定がない')
    expect(checkNames(ao, { ao: { ...found, decidedOn: '2026-12-31' } })).toEqual([])
  })
})

describe('アプリの人物', () => {
  it('全員の名前を調べてあり、重なりがあれば利用者が決めている', () => {
    const characters = STORY_IDS.flatMap((story) => STORIES[story].members).map((character) => ({
      id: character.id,
      name: characterText(character).name,
      fullName: storyProfiles(character.story)?.characters[character.id]?.fullName
    }))
    expect(checkNames(characters, NAME_CHECKS)).toEqual([])
  })

  it('案内役のナル・ヨルノ・シュノも、正式な名前と呼び名を調べてある', () => {
    const naru = { id: 'naru', name: NARU_NAME, fullName: NARU_FULL_NAME }
    const witch = { id: 'witch', name: WITCH_NAME, fullName: WITCH_FULL_NAME }
    const devil = { id: 'devil', name: DEVIL_NAME, fullName: DEVIL_FULL_NAME }
    expect(checkNames([naru, witch, devil], NAME_CHECKS)).toEqual([])
  })
})

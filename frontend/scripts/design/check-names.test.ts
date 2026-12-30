import { describe, expect, it } from 'vitest'
import { STORIES, STORY_IDS } from '../../src/domain/cpu/story'
import { characterText } from '../../src/presentation/cpuCharacters'
import { storyProfiles } from '../../src/presentation/stories/profiles'
import { checkNames, NAME_CHECKS, UNDECIDED_WHEN_ADDED, type NameCheck } from './check-names'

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
    expect(checkNames(ao, { ao: check() }, [])).toEqual([])
  })

  it('記録のない人物を見つける', () => {
    expect(checkNames(ao, {}, [])).toEqual(['ao: 名前を調べた記録がない'])
  })

  it('調べたあとに名前を変えた人物を見つける', () => {
    expect(checkNames(ao, { ao: check({ callName: 'あか' }) }, []).join()).toContain(
      '調べた名前（あか）と、いまの名前（あお）が違う'
    )
  })

  it('名字だけを変えた人物も見つける', () => {
    const [character] = ao
    const renamed = [{ ...character, fullName: '赤木 あお' }]
    expect(checkNames(renamed, { ao: check() }, [])).toEqual([
      'ao: 調べた名前（青木 あお）と、いまの名前（赤木 あお）が違う。調べ直す'
    ])
  })

  it('調べていない所を見つける', () => {
    expect(checkNames(ao, { ao: check({ sources: ['web'] }) }, [])).toEqual([
      'ao: まだ調べていない所がある（encyclopedia・trademark）'
    ])
  })

  it('重なりがあるのに、利用者の決定がない人物を止める', () => {
    const found = check({ result: 'found' })
    expect(checkNames(ao, { ao: found }, []).join()).toContain('利用者の決定がない')
    expect(checkNames(ao, { ao: { ...found, decidedOn: '2026-12-31' } }, [])).toEqual([])
  })

  it('この検査を作る前から決定を待っている人物は止めない。決まったら、待ちの一覧から外させる', () => {
    const found = check({ result: 'found' })
    expect(checkNames(ao, { ao: found }, ['ao'])).toEqual([])
    expect(checkNames(ao, { ao: { ...found, decidedOn: '2026-12-31' } }, ['ao']).join()).toContain(
      '待ちの一覧から外す'
    )
  })
})

describe('アプリの人物', () => {
  it('全員の名前を調べてあり、重なりがあれば利用者が決めている', () => {
    const characters = STORY_IDS.flatMap((story) => STORIES[story].members).map((character) => ({
      id: character.id,
      name: characterText(character).name,
      fullName: storyProfiles(character.story)?.characters[character.id]?.fullName
    }))
    expect(checkNames(characters, NAME_CHECKS, UNDECIDED_WHEN_ADDED)).toEqual([])
  })
})

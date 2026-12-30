import { describe, expect, it } from 'vitest'
import { STORIES, type Story } from '../cpu/story'
import {
  beatMember,
  beatenUpTo,
  challengeMember,
  masterLevels,
  missingFor,
  nextMember,
  openMembers,
  reachedSteps,
  resolveCharacter,
  storyFaces
} from './storyProgress'

const story = STORIES.komorebi
const ids = (members: readonly { id: string }[]) => members.map(({ id }) => id)
const all = ids(story.members)

describe('storyFaces（ストーリーを選ぶ画面の顔）', () => {
  it.each([
    [0, [0, null, null]],
    [1, [0, 1, null]],
    [2, [0, 1, 2]],
    [5, [0, 4, 5]]
  ])('%i 人に勝ったとき、1 人目と、最近開いた 2 人を出す', (count, expected) => {
    const faces = storyFaces(story, all.slice(0, count)).map((member) => member?.id ?? null)
    expect(faces).toEqual(expected.map((index) => (index === null ? null : all[index])))
  })
})

describe('openMembers（開いている相手）', () => {
  it('はじめは 1 人目だけが開いている', () => {
    expect(ids(openMembers(story, []))).toEqual([all[0]])
  })

  it('次の相手に勝つと、その次の 1 人が開く', () => {
    expect(ids(openMembers(story, all.slice(0, 3)))).toEqual(all.slice(0, 4))
  })

  it('全員に勝っていれば、全員が開いている', () => {
    expect(ids(openMembers(story, all))).toEqual(all)
  })

  it('勝った人の間に新しい人物が入っても、開いている相手は閉じず、新しい人物とも対局できる', () => {
    const beaten = [all[0], all[2]]
    expect(ids(openMembers(story, beaten))).toEqual(all.slice(0, 4))
  })

  it('間が 2 人あいたときは、手前の 1 人から開く', () => {
    expect(ids(openMembers(story, [all[0], all[3]]))).toEqual([all[0], all[1], all[3], all[4]])
  })

  it('レベルが増えると、続きの 1 人が開く', () => {
    const longer: Story = {
      ...story,
      members: [
        ...story.members,
        { ...story.members[0], id: 'new' },
        { ...story.members[0], id: 'later' }
      ]
    }
    expect(ids(openMembers(longer, all))).toEqual([...all, 'new'])
  })

  it('いなくなった人物に勝っていても、数えない', () => {
    expect(ids(openMembers(story, ['gone']))).toEqual([all[0]])
  })
})

describe('nextMember（次の相手）', () => {
  it('順番の中で、まだ勝っていない最初の人', () => {
    expect(nextMember(story, [])?.id).toBe(all[0])
    expect(nextMember(story, [all[0], all[2]])?.id).toBe(all[1])
  })

  it('全員に勝っていれば、いない', () => {
    expect(nextMember(story, all)).toBeNull()
  })
})

describe('beatMember（勝ったとき）', () => {
  it('次の相手に勝つと、開いた相手を返す', () => {
    const result = beatMember(story, [], all[0])
    expect(result.beaten).toEqual([all[0]])
    expect(result.opened?.id).toBe(all[1])
    expect(result.completed).toBe(false)
  })

  it('勝ったことのある相手にもう一度勝っても、何も開かない', () => {
    const beaten = all.slice(0, 2)
    expect(beatMember(story, beaten, all[0])).toEqual({ beaten, opened: null, completed: false })
  })

  it('最後の 1 人に勝つと、全員に勝ったことになる。もう一度勝っても、知らせない', () => {
    const last = all[all.length - 1]
    expect(beatMember(story, all.slice(0, -1), last)).toEqual({
      beaten: all,
      opened: null,
      completed: true
    })
    expect(beatMember(story, all, last).completed).toBe(false)
  })
})

describe('beatMember（対局の途中に、別のタブで進行を消したとき）', () => {
  it('まだ開いていない相手に勝っても、数えない', () => {
    expect(beatMember(story, [], all[5])).toEqual({ beaten: [], opened: null, completed: false })
  })

  it('1 人目に勝ったときは、数える', () => {
    expect(beatMember(story, [], all[0]).beaten).toEqual([all[0]])
  })
})

describe('beatenUpTo（前の版からの引き継ぎ）', () => {
  it('勝ったことのあるいちばん高いレベルまでの人物を、勝ったことにする', () => {
    const beaten = beatenUpTo(story, 2)
    expect(beaten).toEqual(ids(story.members.filter(({ level }) => level <= 2)))
  })

  it('勝ったことがなければ、だれもいない', () => {
    expect(beatenUpTo(story, null)).toEqual([])
  })
})

describe('resolveCharacter（選んだ相手を、開いている相手にそろえる）', () => {
  it('おまかせと、開いている相手は、そのまま', () => {
    expect(resolveCharacter(story, [], 'random')).toBe('random')
    expect(resolveCharacter(story, [all[0]], all[0])).toBe(all[0])
  })

  it('開いていない相手・いない相手・「次の相手」は、次の相手にする', () => {
    for (const chosen of [all[9], 'gone', 'next']) {
      expect(resolveCharacter(story, [all[0]], chosen)).toBe(all[1])
    }
  })

  it('全員に勝っていて次の相手がいなければ、おまかせにする', () => {
    expect(resolveCharacter(story, all, 'next')).toBe('random')
  })
})

describe('達人', () => {
  const [first, second, third] = all
  const badges = { quick: [first, second, third], handicap: [second, third] }

  it('早指しと駒落ちのバッジが、その人物に 2 つそろうと挑める。ほかの縛りには要らない', () => {
    expect(missingFor('master', badges, first)).toEqual(['handicap'])
    expect(missingFor('master', badges, second)).toEqual([])
    expect(missingFor('quick', {}, first)).toEqual([])
  })

  it('選んである人物に挑めなければ、挑める人のうち、まだ達人のバッジのない人にする', () => {
    expect(challengeMember(story, badges, 'master', third)).toBe(third)
    expect(challengeMember(story, badges, 'master', first)).toBe(second)
    expect(challengeMember(story, { ...badges, master: [second] }, 'master', first)).toBe(third)
    expect(challengeMember(story, {}, 'master', first)).toBeNull()
  })

  it('レベルごとに、だれか 1 人でよい。レベル 20 だけでは 1 / 20', () => {
    const count = (master: readonly string[]) =>
      masterLevels(story, { master }).filter(({ mastered }) => mastered).length
    expect(masterLevels(story, {})).toHaveLength(20)
    expect(count([first, second])).toBe(1)
    expect(count([all[all.length - 1]])).toBe(1)
    expect(count(all)).toBe(20)
  })
})

describe('reachedSteps（届いた段）', () => {
  const levels = [...new Set(story.members.map(({ level }) => level))]
  const firsts = levels.map((level) => story.members.find((each) => each.level === level)!.id)

  it('まだ勝っていなければ、何もない', () => {
    expect(reachedSteps(story, [], {})).toEqual([])
  })

  it('同じレベルの、だれか 1 人に勝てば、そのレベルに届く', () => {
    const same = ids(story.members.filter(({ level }) => level === 1))
    expect(same.length).toBeGreaterThan(1)
    expect(reachedSteps(story, same.slice(0, 1), {})).toEqual(['L01'])
    expect(reachedSteps(story, same, {})).toEqual(['L01'])
  })

  it('全員に勝つと all。外してある人は数えない', () => {
    const steps = reachedSteps(story, all, {})
    expect(steps).toHaveLength(21)
    expect(steps.slice(-2)).toEqual(['L20', 'all'])
    const beaten = all.slice(0, -1)
    expect(reachedSteps(story, beaten, {})).not.toContain('all')
    const shown = { ...story, members: story.members.slice(0, -1) }
    expect(reachedSteps(story, beaten, {}, shown)).toContain('all')
  })

  it('縛りは 1 人に勝てば届く。達人は、達成したレベルの数も数える', () => {
    expect(reachedSteps(story, [], { quick: [all[0]], handicap: [all[1]] })).toEqual([
      'quick',
      'handicap'
    ])
    expect(reachedSteps(story, [], { master: firsts.slice(0, 3) })).toEqual([
      'master',
      'M01',
      'M02',
      'M03'
    ])
  })
})

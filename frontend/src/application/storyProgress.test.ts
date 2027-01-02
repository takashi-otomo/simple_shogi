import { describe, expect, it } from 'vitest'
import { createCast } from '../domain/cpu/cast'
import { STORIES, PUBLIC_STORY_IDS } from '../domain/cpu/story'
import { emptyProgress } from '../domain/record/achievements'
import type { AchievementProgress } from '../domain/record/types'
import type { StoryBadges, StoryWins } from '../domain/record/storyProgress'
import { DEFAULT_SETTINGS } from '../domain/settings/settings'
import type { GameSettings } from '../domain/settings/types'
import { createLocalStorageStoryProgressRepository } from '../infrastructure/storage/localStorageStoryProgressRepository'
import { memoryStorage } from '../test/memoryStorage'
import { cpuRecord } from '../test/records'
import {
  awardStoryWin,
  loadStoryWins,
  beatenStory,
  openStory,
  resetStoryWins,
  selectNextOpponent,
  settleCharacters
} from './storyProgress'

const { members } = STORIES.komorebi
const ids = members.map(({ id }) => id)
const earned = { achievedAt: '2026-12-26T00:00:00.000Z', usedUndo: false }

const setup = (progress: AchievementProgress | null = null) => ({
  storyProgress: createLocalStorageStoryProgressRepository(memoryStorage()),
  achievements: { load: () => progress, save: () => {} }
})

describe('loadStoryWins', () => {
  it('はじめて使う人は、だれにも勝っていない', () => {
    expect(loadStoryWins(setup()).komorebi).toEqual([])
  })

  it('前の版の達成から、いちばん高いレベルまでの人物を勝ったことにして、保存する', () => {
    const services = setup({
      ...emptyProgress,
      achieved: { 'win-level-1': earned, 'win-level-3': earned, 'win-handicap-receiver': earned }
    })
    const expected = members.filter(({ level }) => level <= 3).map(({ id }) => id)
    expect(loadStoryWins(services).komorebi).toEqual(expected)
    expect(services.storyProgress.load()).toEqual({ komorebi: expected })
  })

  it('一度保存したら、後から増えた達成では開かない（自由対戦で勝っても、進まない）', () => {
    const services = setup({ ...emptyProgress, achieved: { 'win-level-9': earned } })
    services.storyProgress.save({ komorebi: [ids[0]] })
    expect(loadStoryWins(services).komorebi).toEqual([ids[0]])
  })
})

describe('awardStoryWin', () => {
  const character = members[0]
  const win = cpuRecord({ level: character.level })
  const cpu = { ...win.cpu!, character }

  it('人物に勝つと、保存して、開いた相手を返す', () => {
    const { storyProgress } = setup()
    expect(awardStoryWin(storyProgress, cpu, win.winner).opened).toBe(members[1])
    expect(storyProgress.load()).toEqual({ komorebi: [ids[0]] })
  })

  it('指している間に外された人物に勝っても、勝ちは残す。外した人物は、次の相手にしない', () => {
    const { storyProgress } = setup()
    const { stories } = createCast(PUBLIC_STORY_IDS, {
      stories: [],
      members: [`komorebi/${ids[0]}`, `komorebi/${ids[1]}`]
    })
    expect(awardStoryWin(storyProgress, cpu, win.winner, stories).opened).toBeNull()
    expect(storyProgress.load()).toEqual({ komorebi: [ids[0]] })
  })

  it('負け・引き分け・人物のいない自由対戦では、進まない', () => {
    const { storyProgress } = setup()
    expect(awardStoryWin(storyProgress, cpu, cpu.side).opened).toBeNull()
    expect(awardStoryWin(storyProgress, cpu, null).opened).toBeNull()
    expect(awardStoryWin(storyProgress, win.cpu!, win.winner).opened).toBeNull()
    expect(storyProgress.load()).toBeNull()
  })
})

describe('縛り', () => {
  const [character] = members
  const win = cpuRecord({ level: character.level })
  const cpu = { ...win.cpu!, character, challenge: 'quick' as const }

  it('勝つと、進みは変えずに、その人物にバッジを着ける。2 度目は何も増えない', () => {
    const { storyProgress } = setup()
    storyProgress.save({ komorebi: ids })
    expect(awardStoryWin(storyProgress, cpu, win.winner)).toEqual({
      opened: null,
      completed: false,
      badge: 'quick',
      appeared: null,
      heardFrom: null,
      streak: null
    })
    expect(storyProgress.loadBadges()).toEqual({ komorebi: { quick: [character.id] } })
    expect(storyProgress.load()).toEqual({ komorebi: ids })
    expect(awardStoryWin(storyProgress, cpu, win.winner).badge).toBeNull()
    expect(awardStoryWin(storyProgress, cpu, cpu.side).badge).toBeNull()
  })

  it('全員に勝つまでは、縛りを選んであっても普通に戻す', () => {
    const settings = { ...DEFAULT_SETTINGS, challenge: 'handicap' as const }
    expect(settleCharacters(settings, { komorebi: ids.slice(1) }, {}).challenge).toBeNull()
    expect(settleCharacters(settings, { komorebi: ids }, {}).challenge).toBe('handicap')
  })

  it('達人は、バッジがそろった人物を相手にする。だれもいなければ普通に戻す', () => {
    const settings = { ...DEFAULT_SETTINGS, challenge: 'master' as const }
    const settle = (badges: StoryBadges) => settleCharacters(settings, { komorebi: ids }, badges)
    expect(settle({}).challenge).toBeNull()
    expect(settle({ komorebi: { quick: [ids[3]], handicap: [ids[3]] } })).toMatchObject({
      challenge: 'master',
      cpu: { character: ids[3] }
    })
  })

  it('進行を消すと、そのストーリーのバッジも消える', () => {
    const { storyProgress } = setup()
    storyProgress.saveBadges({
      komorebi: { quick: ['fuuta'] },
      'girls-school': { quick: ['temari'] }
    })
    resetStoryWins(storyProgress, {}, 'komorebi')
    expect(storyProgress.loadBadges()).toEqual({
      komorebi: {},
      'girls-school': { quick: ['temari'] }
    })
  })
})

describe('resetStoryWins（進行のリセット）', () => {
  it('選んだストーリーだけを、空の一覧にして保存する', () => {
    const { storyProgress } = setup()
    storyProgress.save({ komorebi: ids.slice(0, 3), 'girls-school': ['temari'] })
    const expected = { komorebi: [], 'girls-school': ['temari'] }
    expect(resetStoryWins(storyProgress, {}, 'komorebi')).toEqual(expected)
    expect(storyProgress.load()).toEqual(expected)
  })

  it('消した後に読み直しても、達成からの引き継ぎは、もう働かない', () => {
    const services = setup({ ...emptyProgress, achieved: { 'win-level-9': earned } })
    const wins = loadStoryWins(services)
    expect(wins.komorebi).not.toEqual([])
    resetStoryWins(services.storyProgress, wins, 'komorebi')
    expect(loadStoryWins(services).komorebi).toEqual([])
  })

  it('保存を読めないときは、画面の進行から、そのストーリーだけを消す', () => {
    const storyProgress = {
      load: () => null,
      save: () => {},
      loadBadges: () => ({}),
      saveBadges: () => {}
    }
    const wins = { komorebi: [ids[0]], apartment: ['mayu'] }
    expect(resetStoryWins(storyProgress, wins, 'komorebi')).toEqual({
      komorebi: [],
      apartment: ['mayu']
    })
  })
})

describe('openStory', () => {
  it('開いている人物だけのストーリーにする', () => {
    expect(openStory('komorebi', { komorebi: ids.slice(0, 2) }).members).toEqual(
      members.slice(0, 3)
    )
    expect(openStory('komorebi', {}).members).toEqual([members[0]])
  })
})

describe('beatenStory', () => {
  it('勝った人物だけになる', () => {
    const beaten = beatenStory('komorebi', { komorebi: [ids[0], ids[2]] })
    expect(beaten.members).toEqual([members[0], members[2]])
    expect(beatenStory('komorebi', {}).members).toEqual([])
  })
})

describe('selectNextOpponent（勝ったあとの選択）', () => {
  const choose = (character: string): GameSettings => ({
    ...DEFAULT_SETTINGS,
    cpu: { ...DEFAULT_SETTINGS.cpu, character }
  })

  it('次の相手を選んでおく', () => {
    const wins = { komorebi: ids.slice(0, 2) }
    expect(selectNextOpponent(choose(ids[1]), wins).cpu.character).toBe(ids[2])
  })

  it('「おまかせ」と、全員に勝ったあとは、変えない', () => {
    expect(selectNextOpponent(choose('random'), {}).cpu.character).toBe('random')
    expect(selectNextOpponent(choose(ids[1]), { komorebi: ids }).cpu.character).toBe(ids[1])
  })
})

describe('settleCharacters', () => {
  const wins: StoryWins = { komorebi: [ids[0]] }
  const settings: GameSettings = {
    ...DEFAULT_SETTINGS,
    cpu: { ...DEFAULT_SETTINGS.cpu, character: ids[9] },
    watch: {
      ...DEFAULT_SETTINGS.watch,
      sente: { ...DEFAULT_SETTINGS.watch.sente, character: ids[8] },
      gote: { ...DEFAULT_SETTINGS.watch.gote, character: ids[0] }
    }
  }

  it('ストーリーは次の相手に、対 CPU 戦と観戦は、勝っていなければ「おまかせ」にする', () => {
    const practice = (id: string) =>
      settleCharacters({ ...settings, cpu: { ...settings.cpu, practice: id } }, wins, {}).cpu
        .practice
    const { cpu, watch } = settleCharacters(settings, wins, {})
    expect(cpu.character).toBe(ids[1])
    expect(watch.sente.character).toBe('random')
    expect(watch.gote.character).toBe(ids[0])
    expect(practice(ids[1])).toBe('random')
    expect(practice(ids[0])).toBe(ids[0])
  })

  it('はじめて使う人は、1 人目が選ばれている', () => {
    expect(settleCharacters(DEFAULT_SETTINGS, {}, {}).cpu.character).toBe(ids[0])
  })
})

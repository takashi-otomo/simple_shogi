/** ストーリーの進みの読み込みと、勝ったときの保存、選んだ相手のそろえ方 */
import {
  beyondChallenges,
  findBeyond,
  heardMore,
  isLastOpponent,
  type Beyond,
  type Beyonds
} from '../domain/record/beyond'
import type { Challenge } from '../domain/cpu/challenge'
import type { CpuCharacter, StoryId } from '../domain/cpu/character'
import { CPU_LEVELS } from '../domain/cpu/levels'
import type { Cast, Stories } from '../domain/cpu/cast'
import { DEFAULT_STORY, STORIES, STORY_IDS, type Story } from '../domain/cpu/story'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import {
  addBadge,
  challengeMember,
  beatenUpTo,
  beatMember,
  challengesOpen,
  nextMember,
  openMembers,
  reachedSteps,
  resolveCharacter,
  type StoryBadges,
  type StoryWin,
  type StoryWins
} from '../domain/record/storyProgress'
import type { StoryProgressRepository } from '../domain/record/storyProgressRepository'
import { switchStory } from '../domain/settings/settings'
import type { GameSettings } from '../domain/settings/types'
import type { Player } from '../domain/shogi/types'
import { isWatch, type SessionCpu } from './cpuWatch'

/** 保存してある進みを返す。まだ保存が無ければ、前の版で勝ったレベルから一度だけ引き継いで保存する */
export function loadStoryWins({
  storyProgress,
  achievements
}: {
  storyProgress: StoryProgressRepository
  achievements: Pick<AchievementRepository, 'load'>
}): StoryWins {
  const stored = storyProgress.load()
  if (stored) return stored
  const achieved = achievements.load()?.achieved ?? {}
  const highest = CPU_LEVELS.findLast((level) => achieved[`win-level-${level}`]) ?? null
  const wins = { [DEFAULT_STORY]: beatenUpTo(STORIES[DEFAULT_STORY], highest) }
  storyProgress.save(wins)
  return wins
}

/** 人物への勝ちを加えた進み。サーバーも、これで加える */
export function countWin(
  { story, id }: Pick<CpuCharacter, 'story' | 'id'>,
  wins: StoryWins,
  stories: Stories = STORIES
): StoryWin {
  // 指している間に外された人物に勝っても、勝ちは残す
  const inPlay = stories[story].members.some((member) => member.id === id) ? stories : STORIES
  const win = beatMember(inPlay[story], wins[story] ?? [], id)
  const { opened } = win
  return { ...win, opened: opened && stories[story].members.includes(opened) ? opened : null }
}

interface Progress {
  readonly wins: StoryWins
  readonly badges: StoryBadges
}

/** before の後に、新しく届いた段 */
export const newSteps = (
  before: Progress,
  after: Progress,
  stories: Stories = STORIES
): readonly { story: StoryId; step: string }[] =>
  STORY_IDS.flatMap((story) => {
    const steps = ({ wins, badges }: Progress) =>
      reachedSteps(STORIES[story], wins[story] ?? [], badges[story] ?? {}, stories[story])
    const had = steps(before)
    return steps(after)
      .filter((step) => !had.includes(step))
      .map((step) => ({ story, step }))
  })

/** ストーリーの対局の勝ちで、新しく手に入るもの */
export interface StoryReward extends Pick<StoryWin, 'opened' | 'completed'> {
  /** 今回の勝ちで着いたバッジ */
  readonly badge: Challenge | null
  /** 今回の勝ちで現れた、レベル 20 の先の相手 */
  readonly appeared: CpuCharacter | null
  /** 最後の相手との対局の後の、連勝の数。ほかの対局では null */
  readonly streak: number | null
  /** 今回の勝ちで、新しい話を聞けた相手 */
  readonly heardFrom: CpuCharacter | null
}

export const NO_REWARD: StoryReward = {
  opened: null,
  completed: false,
  badge: null,
  appeared: null,
  streak: null,
  heardFrom: null
}

/** サーバーが確かめた後に、レベル 20 の先の相手について、新しく手に入ったもの */
export function beyondReward(
  { character, challenge = null }: { character: CpuCharacter; challenge?: Challenge | null },
  before: Beyond | undefined,
  after: Beyond | undefined
): Partial<StoryReward> {
  if (!after) return {}
  const { id, guest } = character
  const had = challenge && before?.record.badges[challenge]?.includes(id)
  return {
    heardFrom: heardMore(id, before, after) ? (findBeyond(after, id) ?? character) : null,
    appeared: after.people.find((person) => !findBeyond(before, person.id)) ?? null,
    ...(guest && challenge && !had && { badge: challenge }),
    ...(isLastOpponent(character) && { streak: after.record.streak })
  }
}

/** 勝った相手から、新しく手に入るものを決める。保存はしない */
export function rewardOf(
  { character, challenge = null }: { character: CpuCharacter; challenge?: Challenge | null },
  { wins, badges }: { wins: StoryWins; badges: StoryBadges },
  stories: Stories = STORIES
): StoryReward {
  if (challenge) {
    const has = badges[character.story]?.[challenge]?.includes(character.id)
    return { ...NO_REWARD, badge: has ? null : challenge }
  }
  const { opened, completed } = countWin(character, wins, stories)
  return { ...NO_REWARD, opened, completed }
}

/** 終わった対局を進みに加えて保存する。人物に勝ったとき以外は、何も変えない */
export function awardStoryWin(
  storyProgress: StoryProgressRepository,
  cpu: SessionCpu,
  winner: Player | null,
  stories: Stories = STORIES
): StoryReward {
  if (!cpu || isWatch(cpu) || !cpu.character || winner === null || winner === cpu.side) {
    return NO_REWARD
  }
  const { character, challenge } = cpu
  const { story, id } = character
  // レベル 20 の先の勝ちは、サーバーだけが加える
  if (character.guest) return NO_REWARD
  const wins = storyProgress.load() ?? {}
  const badges = storyProgress.loadBadges()
  if (challenge) {
    storyProgress.saveBadges({ ...badges, [story]: addBadge(badges[story] ?? {}, challenge, id) })
  } else {
    storyProgress.save({ ...wins, [story]: countWin(character, wins, stories).beaten })
  }
  return rewardOf({ character, challenge }, { wins, badges }, stories)
}

/**
 * 1 つのストーリーの進行とバッジを消して保存し、新しい進みを返す。wins は、保存を読めないときに使う。
 * 保存ごと消すと、達成からの引き継ぎ（loadStoryWins）がまた働くので、空の一覧にする
 */
export function resetStoryWins(
  storyProgress: StoryProgressRepository,
  wins: StoryWins,
  story: StoryId
): StoryWins {
  const reset = { ...(storyProgress.load() ?? wins), [story]: [] }
  storyProgress.save(reset)
  storyProgress.saveBadges({ ...storyProgress.loadBadges(), [story]: {} })
  return reset
}

/** 開いている人物だけにしたストーリー。対局と観戦の相手は、ここから決める */
export const openStory = (id: StoryId, wins: StoryWins, stories: Stories = STORIES): Story => ({
  ...stories[id],
  members: openMembers(stories[id], wins[id] ?? [])
})

/** 勝った人物だけにしたストーリー。対 CPU 戦と観戦の相手は、ここから決める */
export const beatenStory = (id: StoryId, wins: StoryWins, stories: Stories = STORIES): Story => ({
  ...stories[id],
  members: stories[id].members.filter((member) => wins[id]?.includes(member.id))
})

/**
 * 勝ったあとに開始の画面を開いたとき、「次の相手」が選ばれているようにする。
 * 「おまかせ」と、全員に勝ったあとは、選んであるまま
 */
export function selectNextOpponent(
  settings: GameSettings,
  wins: StoryWins,
  stories: Stories = STORIES
): GameSettings {
  const { cpu, story } = settings
  const next = nextMember(stories[story], wins[story] ?? [])
  if (!next || cpu.character === 'random') return settings
  return { ...settings, cpu: { ...cpu, character: next.id } }
}

/** 選べないストーリーが選んであったら、はじめのストーリーに戻す。それも選べなければ、選べる先頭にする */
export const settleStory = (settings: GameSettings, { ids }: Pick<Cast, 'ids'>): GameSettings =>
  ids.includes(settings.story)
    ? settings
    : switchStory(settings, ids.includes(DEFAULT_STORY) ? DEFAULT_STORY : ids[0])

/**
 * 縛りを、挑める相手と一緒に選ぶ。挑める相手がいなければ、普通にする
 */
export function chooseChallenge(
  settings: GameSettings,
  challenge: Challenge | null,
  badges: StoryBadges,
  stories: Stories = STORIES
): GameSettings {
  const { cpu, story } = settings
  const character =
    challenge && challengeMember(stories[story], badges[story] ?? {}, challenge, cpu.character)
  return character
    ? { ...settings, challenge, cpu: { ...cpu, character } }
    : { ...settings, challenge: null }
}

/** 選んである人物と縛りを、選べるものにそろえる。対 CPU 戦と観戦では、勝った相手でなければ「おまかせ」にする */
export function settleCharacters(
  settings: GameSettings,
  wins: StoryWins,
  badges: StoryBadges,
  stories: Stories = STORIES,
  beyonds: Beyonds = {}
): GameSettings {
  const { cpu, watch, story } = settings
  const beaten = wins[story] ?? []
  const { members } = beatenStory(story, wins, stories)
  const settle = (chosen: string) => (members.some(({ id }) => id === chosen) ? chosen : 'random')
  const settled = {
    ...settings,
    cpu: {
      ...cpu,
      character: resolveCharacter(stories[story], beaten, cpu.character),
      practice: settle(cpu.practice)
    },
    watch: {
      ...watch,
      sente: { character: settle(watch.sente.character) },
      gote: { character: settle(watch.gote.character) }
    }
  }
  const beyond = beyonds[story]
  const guest = findBeyond(beyond, cpu.character)
  if (beyond && guest) {
    const { challenge } = settings
    const ready = challenge !== null && beyondChallenges(beyond, guest.id).includes(challenge)
    return {
      ...settled,
      cpu: { ...settled.cpu, character: guest.id },
      challenge: ready ? challenge : null
    }
  }
  const challenge = challengesOpen(stories[story], beaten) ? settings.challenge : null
  return chooseChallenge(settled, challenge, badges, stories)
}

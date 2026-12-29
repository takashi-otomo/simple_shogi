/** ストーリーの進みの読み込みと、勝ったときの保存、選んだ相手のそろえ方 */
import type { CpuCharacter, StoryId } from '../domain/cpu/character'
import { CPU_LEVELS } from '../domain/cpu/levels'
import type { Cast, Stories } from '../domain/cpu/cast'
import { DEFAULT_STORY, STORIES, type Story } from '../domain/cpu/story'
import type { AchievementRepository } from '../domain/record/achievementRepository'
import {
  beatenUpTo,
  beatMember,
  nextMember,
  openMembers,
  resolveCharacter,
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

/** 終わった対局を進みに加えて保存する。人物に勝ったとき以外は、何も変えない */
export function awardStoryWin(
  storyProgress: StoryProgressRepository,
  cpu: SessionCpu,
  winner: Player | null,
  stories: Stories = STORIES
): Pick<StoryWin, 'opened' | 'completed'> {
  if (!cpu || isWatch(cpu) || !cpu.character || winner === null || winner === cpu.side) {
    return { opened: null, completed: false }
  }
  const wins = storyProgress.load() ?? {}
  const { beaten, opened, completed } = countWin(cpu.character, wins, stories)
  storyProgress.save({ ...wins, [cpu.character.story]: beaten })
  return { opened, completed }
}

/**
 * 1 つのストーリーの進行を消して保存し、新しい進みを返す。wins は、保存を読めないときに使う。
 * 保存ごと消すと、達成からの引き継ぎ（loadStoryWins）がまた働くので、空の一覧にする
 */
export function resetStoryWins(
  storyProgress: StoryProgressRepository,
  wins: StoryWins,
  story: StoryId
): StoryWins {
  const reset = { ...(storyProgress.load() ?? wins), [story]: [] }
  storyProgress.save(reset)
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

/** 選んである人物を、選べる人物にそろえる。対 CPU 戦と観戦では、勝った相手でなければ「おまかせ」にする */
export function settleCharacters(
  settings: GameSettings,
  wins: StoryWins,
  stories: Stories = STORIES
): GameSettings {
  const { cpu, watch, story } = settings
  const beaten = wins[story] ?? []
  const { members } = beatenStory(story, wins, stories)
  const settle = (chosen: string) => (members.some(({ id }) => id === chosen) ? chosen : 'random')
  return {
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
}

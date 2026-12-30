/** ストーリーの進み: だれに勝ったかと、だれと対局できるか（docs/story-switching.md の 3 章） */
import type { CpuCharacter, StoryId } from '../cpu/character'
import { CHALLENGES, MASTER_NEEDS, type Challenge } from '../cpu/challenge'
import type { CpuLevel } from '../cpu/levels'
import type { Story } from '../cpu/story'

/** ストーリーごとの、勝った人物の id */
export type StoryWins = Readonly<Partial<Record<StoryId, readonly string[]>>>

/** 1 つのストーリーの、縛りごとの、バッジが着いた人物の id */
export type Badges = Readonly<Partial<Record<Challenge, readonly string[]>>>
export type StoryBadges = Readonly<Partial<Record<StoryId, Badges>>>

/** 次の相手。順番の中で、まだ勝っていない最初の人。全員に勝っていれば null */
export const nextMember = (
  { members }: Pick<Story, 'members'>,
  beaten: readonly string[]
): CpuCharacter | null => members.find(({ id }) => !beaten.includes(id)) ?? null

/** 縛りに挑めるか。全員に勝つと開く */
export const challengesOpen = (story: Story, beaten: readonly string[]): boolean =>
  nextMember(story, beaten) === null

/** 勝った人物にバッジを着ける。もう着いていれば、そのまま返す */
export function addBadge(badges: Badges, challenge: Challenge, id: string): Badges {
  const wearing = badges[challenge] ?? []
  return wearing.includes(id) ? badges : { ...badges, [challenge]: [...wearing, id] }
}

/** その人物に着いているバッジ */
export const wornBy = (badges: Badges, id: string): readonly Challenge[] =>
  CHALLENGES.filter((challenge) => badges[challenge]?.includes(id))

/** その縛りに挑むために、まだ足りないバッジ。達人だけは、その人物の早指しと駒落ちが要る */
export const missingFor = (
  challenge: Challenge,
  badges: Badges,
  id: string
): readonly Challenge[] =>
  challenge === 'master' ? MASTER_NEEDS.filter((need) => !badges[need]?.includes(id)) : []

/**
 * 縛りで指す相手。選んである人物に挑めなければ、挑める人のうち、まだバッジのない最初の人にする。
 * 挑める人がいなければ null
 */
export function challengeMember(
  { members }: Pick<Story, 'members'>,
  badges: Badges,
  challenge: Challenge,
  chosen: string
): string | null {
  const ready = members.filter(({ id }) => missingFor(challenge, badges, id).length === 0)
  const fresh = ready.find(({ id }) => !badges[challenge]?.includes(id))
  return (ready.find(({ id }) => id === chosen) ?? fresh ?? ready[0])?.id ?? null
}

export interface StoryLevel {
  readonly level: CpuLevel
  /** だれか 1 人に達人のバッジが着いているか */
  readonly mastered: boolean
}

/** ストーリーにあるレベルと、達人を達成したか。同じレベルの、だれか 1 人でよい */
export function masterLevels(
  { members }: Pick<Story, 'members'>,
  badges: Badges
): readonly StoryLevel[] {
  const mastered = members.filter(({ id }) => badges.master?.includes(id))
  return [...new Set(members.map(({ level }) => level))].map((level) => ({
    level,
    mastered: mastered.some((member) => member.level === level)
  }))
}

const twoDigits = (value: number): string => String(value).padStart(2, '0')

/**
 * 届いた段の名前。運営が、どこまで進んだ人が何人いるかを数えるのに使う。
 * - L01〜 … そのレベルの、だれか 1 人に勝った
 * - all … 全員に勝った
 * - quick・handicap・master … その縛りのバッジが 1 つ以上ある
 * - M01〜 … 達人を達成したレベルの数
 * @param shown 外した人物を除いたストーリー。全員に勝ったかは、これで決める
 */
export function reachedSteps(
  story: Pick<Story, 'members'>,
  beaten: readonly string[],
  badges: Badges,
  shown: Pick<Story, 'members'> = story
): readonly string[] {
  const won = story.members.filter(({ id }) => beaten.includes(id))
  const mastered = masterLevels(story, badges).filter((each) => each.mastered)
  return [
    ...new Set(won.map(({ level }) => `L${twoDigits(level)}`)),
    ...(nextMember(shown, beaten) === null ? ['all'] : []),
    ...CHALLENGES.filter((challenge) => badges[challenge]?.length),
    ...mastered.map((_, index) => `M${twoDigits(index + 1)}`)
  ]
}

/** 開いている相手。勝った人の全員、次の相手、勝った人の中でいちばん後ろの人の次の人 */
export function openMembers(story: Story, beaten: readonly string[]): readonly CpuCharacter[] {
  const { members } = story
  const next = nextMember(story, beaten)
  const lastBeaten = members.findLastIndex(({ id }) => beaten.includes(id))
  return members.filter(
    (member, index) => beaten.includes(member.id) || member === next || index === lastBeaten + 1
  )
}

/**
 * ストーリーを選ぶ画面に顔を出す 3 つの枠。1 人目はいつも出し、残りは最近開いた 2 人。
 * まだ開いていない枠は null にして、だれがいるかを先に見せない
 */
export function storyFaces(
  story: Story,
  beaten: readonly string[]
): readonly (CpuCharacter | null)[] {
  const [first, ...rest] = openMembers(story, beaten)
  const recent = rest.slice(-2)
  return [first, recent[0] ?? null, recent[1] ?? null]
}

export interface StoryWin {
  readonly beaten: readonly string[]
  /** 今回の勝ちで開いた相手 */
  readonly opened: CpuCharacter | null
  /** 今回の勝ちで、はじめて全員に勝ったか */
  readonly completed: boolean
}

/**
 * 勝った人物を加える。対局の途中に別のタブで進行を消すと、まだ開いていない相手に勝つことがある。
 * 数えると、その次の相手まで開いてしまうので、加えない
 */
export function beatMember(story: Story, beaten: readonly string[], id: string): StoryWin {
  const before = openMembers(story, beaten)
  if (beaten.includes(id) || !before.some((member) => member.id === id)) {
    return { beaten, opened: null, completed: false }
  }
  const after = [...beaten, id]
  return {
    beaten: after,
    opened: openMembers(story, after).find((member) => !before.includes(member)) ?? null,
    completed: nextMember(story, after) === null
  }
}

/** level までの全員。順番に開くようになる前（#404）に勝っていた人の引き継ぎに使う */
export const beatenUpTo = ({ members }: Story, level: CpuLevel | null): readonly string[] =>
  members.filter((member) => level !== null && member.level <= level).map(({ id }) => id)

/** 選んである相手を、対局できる相手にそろえる。開いていない相手と「next」は、次の相手にする */
export function resolveCharacter(story: Story, beaten: readonly string[], chosen: string): string {
  if (chosen === 'random' || openMembers(story, beaten).some(({ id }) => id === chosen)) {
    return chosen
  }
  return nextMember(story, beaten)?.id ?? 'random'
}

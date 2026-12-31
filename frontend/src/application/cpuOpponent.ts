/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { CpuOpponent } from '../domain/cpu/opponent'
import { cpuFullName } from '../domain/cpu/opponent'
import { storyTerms } from '../domain/settings/storyTerms'
import { decideStyle, type CpuCharacter } from '../domain/cpu/character'
import type { Story } from '../domain/cpu/story'
import { availableStyles, type CpuStyle } from '../domain/cpu/style'
import type { Game } from '../domain/game/game'
import { cpuSideInHandicap } from '../domain/settings/settings'
import type {
  CpuSelection,
  CpuSettings,
  GameSettings,
  PlayerNames,
  SideChoice,
  WatchSettings
} from '../domain/settings/types'
import type { Handicap } from '../domain/shogi/handicap'
import { opponent } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'
import { cpuOf, isWatch, isWatchOver, type CpuWatch, type SessionCpu } from './cpuWatch'

/** @param random 0 以上 1 未満の乱数。振り駒のときだけ使う */
export function decideHumanSide(choice: SideChoice, random: () => number): Player {
  if (choice !== 'random') return choice
  return random() < 0.5 ? 'sente' : 'gote'
}

/**
 * 選んだ設定から、相手の CPU を決める。振り駒と「おまかせ」は、ここで 1 つに決まる
 * @param story 選べる人物だけにしたストーリー
 */
export function createCpuOpponent(
  story: Story,
  settings: CpuSettings,
  random: () => number,
  handicap: Handicap | null = null
): CpuOpponent {
  const cpuSide = handicap
    ? cpuSideInHandicap(settings.handicapSide)
    : opponent(decideHumanSide(settings.side, random))
  return {
    side: cpuSide,
    ...decideCharacter(story, settings, random, availableStyles(handicap, cpuSide))
  }
}

/** ストーリーの相手を決める。縛りでは、手番と駒を落とす側も決まっている */
export function createStoryOpponent(
  story: Story,
  { cpu, challenge }: Pick<GameSettings, 'cpu' | 'challenge'>,
  random: () => number
): CpuOpponent {
  if (!challenge) return { ...createCpuOpponent(story, cpu, random), inStory: true }
  const character = pickMember(story, cpu, random)
  const { handicap } = storyTerms(challenge, character.level)
  const settings: CpuSettings = {
    ...cpu,
    character: character.id,
    side: 'random',
    handicapSide: 'human'
  }
  return { ...createCpuOpponent(story, settings, random, handicap), inStory: true, challenge }
}

/** レベル 20 の先の相手。平手でも縛りでも、手番は選ばせない。戦法は、サーバーの券で決まる */
export const createBeyondOpponent = (
  person: CpuCharacter,
  { cpu, challenge }: Pick<GameSettings, 'cpu' | 'challenge'>,
  random: () => number
): CpuOpponent =>
  createStoryOpponent(
    { id: person.story, status: 'public', members: [person] },
    { cpu: { ...cpu, side: 'random' }, challenge },
    random
  )

const pickMember = ({ members }: Story, { character }: CpuSelection, random: () => number) =>
  members.find(({ id }) => id === character) ?? members[Math.floor(random() * members.length)]

/** その人のレベルとクセで指す相手。駒落ちで使えない戦法なら、決まった戦法なしで指す */
function decideCharacter(
  story: Story,
  selection: CpuSelection,
  random: () => number,
  usable: readonly CpuStyle[]
): Omit<CpuOpponent, 'side'> {
  const character = pickMember(story, selection, random)
  const style = decideStyle(character, usable, random)
  return {
    level: character.level,
    character,
    style: style && usable.includes(style) ? style : null,
    ...(character.taste && { taste: character.taste })
  }
}

/** 観戦の両方の CPU を決める（平手） */
export function createCpuWatch(
  story: Story,
  { sente, gote }: WatchSettings,
  random: () => number
): CpuWatch {
  const seat = (side: Player, choice: CpuSelection) =>
    decideCharacter(story, choice, random, availableStyles(null, side))
  return { sente: seat('sente', sente), gote: seat('gote', gote) }
}

export function isCpuTurn(session: { game: Game; cpu: SessionCpu }): boolean {
  const { game, cpu } = session
  if (game.status !== 'playing' || isWatchOver(session)) return false
  return cpuOf(cpu, game.position.turn) !== null
}

/** いまの対局の対局者名。CPU の側は CPU の名前にする */
export function playerNamesOf(settings: GameSettings, cpu: SessionCpu): PlayerNames {
  if (!cpu) return settings.players
  if (isWatch(cpu)) return { sente: cpuFullName(cpu.sente), gote: cpuFullName(cpu.gote) }
  const human = settings.cpu.humanName
  const name = cpuFullName(cpu)
  return cpu.side === 'sente' ? { sente: name, gote: human } : { sente: human, gote: name }
}

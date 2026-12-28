/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { CpuOpponent } from '../domain/cpu/opponent'
import { cpuFullName } from '../domain/cpu/opponent'
import { decideStyle } from '../domain/cpu/character'
import type { Story } from '../domain/cpu/story'
import { CPU_STYLES, styleChoices } from '../domain/cpu/style'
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
 * @param story 相手の人物のストーリー。自由対戦なら null
 */
export function createCpuOpponent(
  story: Story | null,
  settings: CpuSettings,
  random: () => number,
  handicap: Handicap | null = null
): CpuOpponent {
  const cpuSide = handicap
    ? cpuSideInHandicap(settings.handicapSide)
    : opponent(decideHumanSide(settings.side, random))
  return {
    side: cpuSide,
    ...(story
      ? decideCharacter(story, settings, random)
      : decideFreeCpu(settings, handicap, cpuSide, random))
  }
}

/** ストーリーの相手。いつも平手で、その人のレベルとクセで指す */
function decideCharacter(
  { members }: Story,
  { character: chosen }: Pick<CpuSelection, 'character'>,
  random: () => number
): Omit<CpuOpponent, 'side'> {
  const character =
    members.find(({ id }) => id === chosen) ?? members[Math.floor(random() * members.length)]
  return {
    level: character.level,
    character,
    style: decideStyle(character, CPU_STYLES, random),
    ...(character.taste && { taste: character.taste })
  }
}

/** 自由対戦の、人物のいない CPU。使える戦法がなければ、決まった戦法なしで指す */
function decideFreeCpu(
  { level, style }: Pick<CpuSelection, 'level' | 'style'>,
  handicap: Handicap | null,
  side: Player,
  random: () => number
): Omit<CpuOpponent, 'side'> {
  const styles = styleChoices(level, handicap, side)
  const chosen = styles.find((other) => other === style)
  return { level, style: chosen ?? decideStyle({ style: null, anyStyle: true }, styles, random) }
}

/** 観戦の両方の CPU を決める（平手） */
export function createCpuWatch(
  story: Story | null,
  { sente, gote }: WatchSettings,
  random: () => number
): CpuWatch {
  const seat = (side: Player, choice: CpuSelection) =>
    story ? decideCharacter(story, choice, random) : decideFreeCpu(choice, null, side, random)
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

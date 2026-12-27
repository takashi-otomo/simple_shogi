/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { CpuOpponent } from '../domain/cpu/opponent'
import { cpuFullName } from '../domain/cpu/opponent'
import { availableCharacters, CPU_PROFILES, type CpuCharacterId } from '../domain/cpu/character'
import type { Game } from '../domain/game/game'
import type {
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

/** 駒落ちで CPU が指す側。駒を落とす側が上手（後手の側） */
export const cpuSideInHandicap = (handicapSide: CpuSettings['handicapSide']): Player =>
  handicapSide === 'cpu' ? 'gote' : 'sente'

/** 選んだ設定から、相手の CPU を決める。振り駒とおまかせの人物は、ここで 1 つに決まる */
export function createCpuOpponent(
  { level, character, side, handicapSide }: CpuSettings,
  random: () => number,
  handicap: Handicap | null = null
): CpuOpponent {
  const cpuSide = handicap
    ? cpuSideInHandicap(handicapSide)
    : opponent(decideHumanSide(side, random))
  return {
    side: cpuSide,
    level,
    ...decideCharacter(character, availableCharacters(handicap, cpuSide), random)
  }
}

/** 選んだ人物が使えなければ（おまかせと駒落ち）、使える中から 1 人に決める。だれも使えなければ null */
function decideCharacter(
  chosen: CpuSettings['character'],
  characters: readonly CpuCharacterId[],
  random: () => number
): Pick<CpuOpponent, 'character' | 'style'> {
  const character =
    characters.find((available) => available === chosen) ??
    characters[Math.floor(random() * characters.length)] ??
    null
  return { character, style: character && CPU_PROFILES[character].style }
}

/** 観戦の両方の CPU を決める（平手） */
export function createCpuWatch({ sente, gote }: WatchSettings, random: () => number): CpuWatch {
  const seat = (side: Player, { level, character }: WatchSettings['sente']) => ({
    level,
    ...decideCharacter(character, availableCharacters(null, side), random)
  })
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

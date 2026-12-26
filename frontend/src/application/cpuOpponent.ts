/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { CpuOpponent } from '../domain/cpu/opponent'
import { cpuFullName } from '../domain/cpu/opponent'
import { CPU_STYLES } from '../domain/cpu/style'
import type { Game } from '../domain/game/game'
import type { CpuSettings, GameSettings, PlayerNames, SideChoice } from '../domain/settings/types'
import { opponent } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'

/** @param random 0 以上 1 未満の乱数。振り駒のときだけ使う */
export function decideHumanSide(choice: SideChoice, random: () => number): Player {
  if (choice !== 'random') return choice
  return random() < 0.5 ? 'sente' : 'gote'
}

/** 選んだ設定から、相手の CPU を決める。振り駒とおまかせの戦法は、ここで 1 つに決まる */
export function createCpuOpponent(
  { level, style, side }: CpuSettings,
  random: () => number
): CpuOpponent {
  return {
    side: opponent(decideHumanSide(side, random)),
    level,
    style: style === 'random' ? CPU_STYLES[Math.floor(random() * CPU_STYLES.length)] : style
  }
}

export function isCpuTurn({ game, cpu }: { game: Game; cpu: CpuOpponent | null }): boolean {
  return game.status === 'playing' && cpu?.side === game.position.turn
}

/** いまの対局の対局者名。CPU の側は CPU の名前にする */
export function playerNamesOf(settings: GameSettings, cpu: CpuOpponent | null): PlayerNames {
  if (!cpu) return settings.players
  const human = settings.cpu.humanName
  const name = cpuFullName(cpu)
  return cpu.side === 'sente' ? { sente: name, gote: human } : { sente: human, gote: name }
}

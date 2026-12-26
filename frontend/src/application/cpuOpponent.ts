/** CPU との対局の決まり: どちらが CPU か、いま CPU の番か */
import type { CpuOpponent } from '../domain/cpu/opponent'
import { cpuFullName } from '../domain/cpu/opponent'
import { availableStyles } from '../domain/cpu/style'
import type { Game } from '../domain/game/game'
import type { CpuSettings, GameSettings, PlayerNames, SideChoice } from '../domain/settings/types'
import type { Handicap } from '../domain/shogi/handicap'
import { opponent } from '../domain/shogi/pieces'
import type { Player } from '../domain/shogi/types'

/** @param random 0 以上 1 未満の乱数。振り駒のときだけ使う */
export function decideHumanSide(choice: SideChoice, random: () => number): Player {
  if (choice !== 'random') return choice
  return random() < 0.5 ? 'sente' : 'gote'
}

/** 駒落ちで CPU が指す側。駒を落とす側が上手（後手の側） */
export const cpuSideInHandicap = (handicapSide: CpuSettings['handicapSide']): Player =>
  handicapSide === 'cpu' ? 'gote' : 'sente'

/** 選んだ設定から、相手の CPU を決める。振り駒とおまかせの戦法は、ここで 1 つに決まる */
export function createCpuOpponent(
  { level, style, side, handicapSide }: CpuSettings,
  random: () => number,
  handicap: Handicap | null = null
): CpuOpponent {
  const cpuSide = handicap
    ? cpuSideInHandicap(handicapSide)
    : opponent(decideHumanSide(side, random))
  const styles = availableStyles(handicap, cpuSide)
  // 選んだ戦法が駒落ちで使えなければ、おまかせと同じに決める
  const chosen =
    styles.find((available) => available === style) ?? styles[Math.floor(random() * styles.length)]
  return { side: cpuSide, level, style: chosen ?? null }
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

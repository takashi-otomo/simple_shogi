import type { GameResult } from '../domain/game/game'
import type { Player } from '../domain/shogi/types'
import { opponent } from '../domain/shogi/pieces'
import type { GameSettings } from '../domain/settings/types'
import { playModeOf } from '../domain/settings/playMode'
import { isWatch, type SessionCpu } from './cpuWatch'
import type { GameUsage } from './ports/usage'

/**
 * 対局の設定から、使われ方として送ってよい項目だけを取り出す
 * @param you オンラインの対局での自分の側
 */
export function gameUsage(
  settings: GameSettings,
  cpu: SessionCpu,
  you: Player | null = null
): GameUsage {
  const { mainSeconds, byoyomiSeconds } = settings.timeControl
  return {
    play_mode: you ? 'online' : playModeOf(settings),
    ...(cpu && { story: settings.story }),
    ...(cpu && !isWatch(cpu) && { character: cpu.character?.id, level: cpu.level }),
    handicap: settings.handicap ?? 'none',
    time_limit: mainSeconds > 0 || byoyomiSeconds > 0
  }
}

/** 使っている人から見た勝ち負け。1 台を 2 人で使う対局・観戦・運営が終わらせた対局では決めない */
export function outcomeOf(
  cpu: SessionCpu,
  { winner, endReason }: GameResult,
  you: Player | null = null
): 'win' | 'lose' | 'draw' | 'none' {
  if (isWatch(cpu) || endReason === 'stopped') return 'none'
  const human = cpu ? opponent(cpu.side) : you
  if (!human) return 'none'
  if (winner === null) return 'draw'
  return winner === human ? 'win' : 'lose'
}

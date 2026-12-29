import type { Player } from '../domain/shogi/types'
import type { GameSettings } from '../domain/settings/types'
import { playModeOf } from '../domain/settings/playMode'
import { isWatch, type SessionCpu } from './cpuWatch'
import type { GameUsage } from './ports/usage'

/** 対局の設定から、使われ方として送ってよい項目だけを取り出す */
export function gameUsage(settings: GameSettings, cpu: SessionCpu): GameUsage {
  const { mainSeconds, byoyomiSeconds } = settings.timeControl
  return {
    play_mode: playModeOf(settings),
    ...(cpu && { story: settings.story }),
    ...(cpu && !isWatch(cpu) && { character: cpu.character?.id, level: cpu.level }),
    handicap: settings.handicap ?? 'none',
    time_limit: mainSeconds > 0 || byoyomiSeconds > 0
  }
}

/** 使っている人から見た勝ち負け。人どうしと観戦では決めない */
export function outcomeOf(
  cpu: SessionCpu,
  winner: Player | null
): 'win' | 'lose' | 'draw' | 'none' {
  if (!cpu || isWatch(cpu)) return 'none'
  if (winner === null) return 'draw'
  return winner === cpu.side ? 'lose' : 'win'
}

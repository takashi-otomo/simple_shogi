import { playerName } from '../shogi/pieces'
import type { GameSettings, PlayerNames } from './types'
import type { Player } from '../shogi/types'

/** 名前の最大文字数 */
export const MAX_NAME_LENGTH = 20

/** 持ち時間として選べる値（秒）。0 は持ち時間なし */
export const MAIN_TIME_OPTIONS = [0, 300, 600, 900, 1800, 3600] as const
/** 秒読みとして選べる値（秒）。0 は秒読みなし */
export const BYOYOMI_OPTIONS = [0, 10, 30, 60] as const

export const DEFAULT_SETTINGS: GameSettings = {
  players: { sente: '', gote: '' },
  timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
}

/** 表示する名前。空なら「先手」「後手」 */
export function displayName(names: PlayerNames, player: Player): string {
  return names[player].trim() || playerName(player)
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? [...value.trim()].slice(0, MAX_NAME_LENGTH).join('') : ''
}

function cleanSeconds<T extends number>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback
}

/** 外から来た値（保存データや入力）を、正しい形の設定にそろえる */
export function normalizeSettings(value: unknown): GameSettings {
  const obj = typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
  const players = (typeof obj.players === 'object' && obj.players !== null ? obj.players : {}) as {
    sente?: unknown
    gote?: unknown
  }
  const time = (
    typeof obj.timeControl === 'object' && obj.timeControl !== null ? obj.timeControl : {}
  ) as { mainSeconds?: unknown; byoyomiSeconds?: unknown }
  return {
    players: { sente: cleanName(players.sente), gote: cleanName(players.gote) },
    timeControl: {
      mainSeconds: cleanSeconds(time.mainSeconds, MAIN_TIME_OPTIONS, 0),
      byoyomiSeconds: cleanSeconds(time.byoyomiSeconds, BYOYOMI_OPTIONS, 0)
    }
  }
}

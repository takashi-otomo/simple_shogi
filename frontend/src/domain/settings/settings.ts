import { CPU_LEVELS } from '../cpu/levels'
import { CPU_STYLES } from '../cpu/style'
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
  opponent: 'human',
  players: { sente: '', gote: '' },
  cpu: { level: 3, style: 'random', side: 'random', humanName: '' },
  timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
}

/** 表示する名前。空なら「先手」「後手」 */
export function displayName(names: PlayerNames, player: Player): string {
  return names[player].trim() || playerName(player)
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? [...value.trim()].slice(0, MAX_NAME_LENGTH).join('') : ''
}

function pickOption<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback
}

const toObject = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/** 外から来た値（保存データや入力）を、正しい形の設定にそろえる */
export function normalizeSettings(value: unknown): GameSettings {
  const obj = toObject(value)
  const cpu = toObject(obj.cpu)
  const players = toObject(obj.players)
  const time = toObject(obj.timeControl)
  return {
    opponent: pickOption(obj.opponent, ['human', 'cpu'], DEFAULT_SETTINGS.opponent),
    players: { sente: cleanName(players.sente), gote: cleanName(players.gote) },
    cpu: {
      level: pickOption(cpu.level, CPU_LEVELS, DEFAULT_SETTINGS.cpu.level),
      style: pickOption(cpu.style, ['random', ...CPU_STYLES], DEFAULT_SETTINGS.cpu.style),
      side: pickOption(cpu.side, ['random', 'sente', 'gote'], DEFAULT_SETTINGS.cpu.side),
      humanName: cleanName(cpu.humanName)
    },
    timeControl: {
      mainSeconds: pickOption(time.mainSeconds, MAIN_TIME_OPTIONS, 0),
      byoyomiSeconds: pickOption(time.byoyomiSeconds, BYOYOMI_OPTIONS, 0)
    }
  }
}

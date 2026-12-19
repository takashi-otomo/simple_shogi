import type { GameSettings, Player, PlayerNames } from './types'

export const SETTINGS_STORAGE_KEY = 'shogi_game_settings_v1'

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

/** 持ち時間の表示（0 → なし、300 → 5分、3600 → 1時間） */
export function formatMainTime(seconds: number): string {
  if (seconds <= 0) return 'なし'
  if (seconds % 3600 === 0) return `${seconds / 3600}時間`
  if (seconds % 60 === 0) return `${seconds / 60}分`
  return `${seconds}秒`
}

/** 秒読みの表示（0 → なし、30 → 30秒） */
export function formatByoyomi(seconds: number): string {
  return seconds <= 0 ? 'なし' : `${seconds}秒`
}

/** 表示する名前。空なら「先手」「後手」 */
export function displayName(names: PlayerNames, player: Player): string {
  const name = names[player].trim()
  if (name !== '') return name
  return player === 'sente' ? '先手' : '後手'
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

export function loadSettings(storage: Storage = localStorage): GameSettings {
  try {
    const raw = storage.getItem(SETTINGS_STORAGE_KEY)
    if (raw === null) return normalizeSettings(null)
    return normalizeSettings(JSON.parse(raw))
  } catch {
    return normalizeSettings(null)
  }
}

export function saveSettings(settings: GameSettings, storage: Storage = localStorage): void {
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalizeSettings(settings)))
  } catch {
    // 保存できなくても対局は続けられる
  }
}

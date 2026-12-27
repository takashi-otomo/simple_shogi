import { CPU_LEVELS } from '../cpu/levels'
import { DEFAULT_STORY, STORIES, STORY_IDS, type Story } from '../cpu/story'
import type { TimeControl } from '../clock/types'
import { HANDICAPS, sideTitle, type Handicap } from '../shogi/handicap'
import type { CpuSettings, GameSettings, PlayerNames, WatchSettings } from './types'
import type { Player } from '../shogi/types'

/** 名前の最大文字数 */
export const MAX_NAME_LENGTH = 20

/** 持ち時間として選べる値（秒）。0 は持ち時間なし */
export const MAIN_TIME_OPTIONS = [0, 300, 600, 900, 1800, 3600] as const
/** 秒読みとして選べる値（秒）。0 は秒読みなし */
export const BYOYOMI_OPTIONS = [0, 10, 30, 60] as const

/** 考慮時間（1 回 1 分）として選べる回数。0 は考慮時間なし */
export const CONSIDERATION_OPTIONS = [0, 3, 5, 10] as const

export const DEFAULT_SETTINGS: GameSettings = {
  opponent: 'human',
  handicap: null,
  players: { sente: '', gote: '' },
  story: DEFAULT_STORY,
  cpu: { level: 3, character: 'random', side: 'random', handicapSide: 'cpu', humanName: '' },
  watch: {
    sente: { level: 3, character: 'random' },
    gote: { level: 3, character: 'random' },
    speed: 'normal'
  },
  timeControl: { mainSeconds: 0, byoyomiSeconds: 0 }
}

export const WATCH_SPEEDS = ['slow', 'normal', 'fast'] as const

/** 表示する名前。空なら「先手」「後手」（駒落ちでは「下手」「上手」） */
export function displayName(
  names: PlayerNames,
  player: Player,
  handicap: Handicap | null = null
): string {
  return names[player].trim() || sideTitle(player, handicap)
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? [...value.trim()].slice(0, MAX_NAME_LENGTH).join('') : ''
}

function pickOption<T>(value: unknown, options: readonly T[], fallback: T): T {
  return options.find((option) => option === value) ?? fallback
}

const toObject = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}

/** 使わない項目は省く。秒読みが無ければ、考慮時間は使えない */
function normalizeTimeControl(value: unknown): TimeControl {
  const time = toObject(value)
  const byoyomiSeconds = pickOption(time.byoyomiSeconds, BYOYOMI_OPTIONS, 0)
  const considerationCount =
    byoyomiSeconds > 0 ? pickOption(time.considerationCount, CONSIDERATION_OPTIONS, 0) : 0
  return {
    mainSeconds: pickOption(time.mainSeconds, MAIN_TIME_OPTIONS, 0),
    byoyomiSeconds,
    ...(considerationCount > 0 ? { considerationCount } : {}),
    ...(time.counting === 'stopwatch' ? { counting: 'stopwatch' } : {})
  }
}

/** 人物を選べるようになる前（#265）に保存した戦法を、その戦法の人物に読み替える */
function characterOfSaved(savedStyle: unknown): CpuSettings['character'] {
  const { members } = STORIES[DEFAULT_STORY]
  const member = members.find(({ style }) => style !== null && style === savedStyle)
  return member?.id ?? DEFAULT_SETTINGS.cpu.character
}

function normalizeStrength(value: unknown, { members }: Story): WatchSettings['sente'] {
  const cpu = toObject(value)
  return {
    level: pickOption(cpu.level, CPU_LEVELS, DEFAULT_SETTINGS.cpu.level),
    character: pickOption(
      cpu.character,
      ['random', ...members.map(({ id }) => id)],
      characterOfSaved(cpu.style)
    )
  }
}

/** 外から来た値（保存データや入力）を、正しい形の設定にそろえる */
export function normalizeSettings(value: unknown): GameSettings {
  const obj = toObject(value)
  const cpu = toObject(obj.cpu)
  const players = toObject(obj.players)
  const watch = toObject(obj.watch)
  const story = pickOption(obj.story, STORY_IDS, DEFAULT_STORY)
  return {
    opponent: pickOption(obj.opponent, ['human', 'cpu', 'watch'], DEFAULT_SETTINGS.opponent),
    handicap: pickOption(obj.handicap, [null, ...HANDICAPS], null),
    players: { sente: cleanName(players.sente), gote: cleanName(players.gote) },
    story,
    cpu: {
      ...normalizeStrength(cpu, STORIES[story]),
      side: pickOption(cpu.side, ['random', 'sente', 'gote'], DEFAULT_SETTINGS.cpu.side),
      handicapSide: pickOption(
        cpu.handicapSide,
        ['cpu', 'human'],
        DEFAULT_SETTINGS.cpu.handicapSide
      ),
      humanName: cleanName(cpu.humanName)
    },
    watch: {
      sente: normalizeStrength(watch.sente, STORIES[story]),
      gote: normalizeStrength(watch.gote, STORIES[story]),
      speed: pickOption(watch.speed, WATCH_SPEEDS, DEFAULT_SETTINGS.watch.speed)
    },
    timeControl: normalizeTimeControl(obj.timeControl)
  }
}

import { CPU_LEVELS } from '../cpu/levels'
import { DEFAULT_STORY, STORIES, STORY_IDS, type Story } from '../cpu/story'
import { CPU_STYLES, styleChoices } from '../cpu/style'
import type { TimeControl } from '../clock/types'
import { HANDICAPS, sideTitle, type Handicap } from '../shogi/handicap'
import type { CpuSelection, CpuSettings, GameSettings, PlayerNames, StoryChoice } from './types'
import type { StoryId } from '../cpu/character'
import type { Player } from '../shogi/types'

/** 名前の最大文字数 */
export const MAX_NAME_LENGTH = 20

/** 持ち時間として選べる値（秒）。0 は持ち時間なし */
export const MAIN_TIME_OPTIONS = [0, 300, 600, 900, 1800, 3600] as const
/** 秒読みとして選べる値（秒）。0 は秒読みなし */
export const BYOYOMI_OPTIONS = [0, 10, 30, 60] as const

/** 考慮時間（1 回 1 分）として選べる回数。0 は考慮時間なし */
export const CONSIDERATION_OPTIONS = [0, 3, 5, 10] as const

const DEFAULT_SELECTION: CpuSelection = { character: 'random', level: 3, style: 'random' }

export const DEFAULT_SETTINGS: GameSettings = {
  opponent: 'human',
  mode: 'story',
  handicap: null,
  players: { sente: '', gote: '' },
  story: DEFAULT_STORY,
  otherStories: {},
  cpu: {
    ...DEFAULT_SELECTION,
    character: 'next',
    side: 'random',
    handicapSide: 'cpu',
    humanName: ''
  },
  watch: {
    sente: DEFAULT_SELECTION,
    gote: DEFAULT_SELECTION,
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
function characterOfSaved(savedStyle: unknown): CpuSettings['character'] | undefined {
  const { members } = STORIES[DEFAULT_STORY]
  return members.find(({ style }) => style !== null && style === savedStyle)?.id
}

/** @param empty 人物の欄がないときの選択 */
function normalizeSelection(
  value: unknown,
  { members }: Story,
  isOld: boolean,
  empty: CpuSelection['character']
): CpuSelection {
  const cpu = toObject(value)
  const unset = (isOld && characterOfSaved(cpu.style)) || empty
  return {
    level: pickOption(cpu.level, CPU_LEVELS, DEFAULT_SELECTION.level),
    style: isOld ? 'random' : pickOption(cpu.style, CPU_STYLES, 'random'),
    character: cpu.character === undefined ? unset : pickCharacter(cpu.character, members)
  }
}

/** いなくなった人物は、次の相手にする */
const pickCharacter = (value: unknown, members: Story['members']): string =>
  pickOption(value, ['random', 'next', ...members.map(({ id }) => id)], 'next')

/** 選んでいないストーリーの分だけを残す */
function normalizeOtherStories(value: unknown, current: StoryId): GameSettings['otherStories'] {
  const saved = toObject(value)
  return Object.fromEntries(
    STORY_IDS.filter((id) => id !== current && saved[id] !== undefined).map((id) => {
      const { cpu, sente, gote } = toObject(saved[id])
      const { members } = STORIES[id]
      const choice: StoryChoice = {
        cpu: pickCharacter(cpu, members),
        sente: pickCharacter(sente, members),
        gote: pickCharacter(gote, members)
      }
      return [id, choice]
    })
  )
}

/** ストーリーを変える。人物は、前に選んでいた人に戻す。はじめてなら、対局は次の相手、観戦はおまかせ */
export function switchStory(settings: GameSettings, story: StoryId): GameSettings {
  if (story === settings.story) return settings
  const { cpu, watch } = settings
  const { [story]: chosen, ...others } = settings.otherStories
  return {
    ...settings,
    story,
    cpu: { ...cpu, character: chosen?.cpu ?? DEFAULT_SETTINGS.cpu.character },
    watch: {
      ...watch,
      sente: { ...watch.sente, character: chosen?.sente ?? DEFAULT_SELECTION.character },
      gote: { ...watch.gote, character: chosen?.gote ?? DEFAULT_SELECTION.character }
    },
    otherStories: {
      ...others,
      [settings.story]: {
        cpu: cpu.character,
        sente: watch.sente.character,
        gote: watch.gote.character
      }
    }
  }
}

/** 駒落ちで CPU が指す側。駒を落とす側が上手（後手の側） */
export const cpuSideInHandicap = (handicapSide: CpuSettings['handicapSide']): Player =>
  handicapSide === 'cpu' ? 'gote' : 'sente'

/** 選んだ強さと手合割で使えない戦法を、「おまかせ」に戻す。戻すものがなければ、同じ設定を返す */
export function settleStyles(settings: GameSettings): GameSettings {
  const { cpu, watch, handicap } = settings
  const settle = <T extends CpuSelection>(choice: T, side: Player, on: Handicap | null): T =>
    choice.style === 'random' || styleChoices(choice.level, on, side).includes(choice.style)
      ? choice
      : { ...choice, style: 'random' }
  const settled = settle(cpu, cpuSideInHandicap(cpu.handicapSide), handicap)
  const sente = settle(watch.sente, 'sente', null)
  const gote = settle(watch.gote, 'gote', null)
  if (settled === cpu && sente === watch.sente && gote === watch.gote) return settings
  return { ...settings, cpu: settled, watch: { ...watch, sente, gote } }
}

/** 外から来た値（保存データや入力）を、正しい形の設定にそろえる */
export function normalizeSettings(value: unknown): GameSettings {
  const obj = toObject(value)
  const cpu = toObject(obj.cpu)
  const players = toObject(obj.players)
  const watch = toObject(obj.watch)
  const story = pickOption(obj.story, STORY_IDS, DEFAULT_STORY)
  const opponent = pickOption<GameSettings['opponent']>(
    obj.opponent,
    ['human', 'cpu', 'watch'],
    DEFAULT_SETTINGS.opponent
  )
  const handicap = pickOption(obj.handicap, [null, ...HANDICAPS], null)
  // 「対局のしかた」がない前の設定（#392）は、CPU と駒落ちで指していた人だけを自由対戦にする
  const isOld = obj.mode === undefined
  return settleStyles({
    opponent,
    mode:
      isOld && opponent === 'cpu' && handicap
        ? 'free'
        : pickOption(obj.mode, ['story', 'free'], DEFAULT_SETTINGS.mode),
    handicap,
    players: { sente: cleanName(players.sente), gote: cleanName(players.gote) },
    story,
    otherStories: normalizeOtherStories(obj.otherStories, story),
    cpu: {
      ...normalizeSelection(cpu, STORIES[story], isOld, DEFAULT_SETTINGS.cpu.character),
      side: pickOption(cpu.side, ['random', 'sente', 'gote'], DEFAULT_SETTINGS.cpu.side),
      handicapSide: pickOption(
        cpu.handicapSide,
        ['cpu', 'human'],
        DEFAULT_SETTINGS.cpu.handicapSide
      ),
      humanName: cleanName(cpu.humanName)
    },
    watch: {
      sente: normalizeSelection(watch.sente, STORIES[story], isOld, DEFAULT_SELECTION.character),
      gote: normalizeSelection(watch.gote, STORIES[story], isOld, DEFAULT_SELECTION.character),
      speed: pickOption(watch.speed, WATCH_SPEEDS, DEFAULT_SETTINGS.watch.speed)
    },
    timeControl: normalizeTimeControl(obj.timeControl)
  })
}

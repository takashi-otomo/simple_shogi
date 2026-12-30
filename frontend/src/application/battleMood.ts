/** 対局中の CPU の人物の表情と、カットインを出す時（#490）。見た目は components が持つ */
import { MATE_SCORE } from '../domain/cpu/search'

export type Mood = 'neutral' | 'joy' | 'anger' | 'sorrow' | 'fun'
/** check は王手、decisive は大きく優勢になった手、mate は詰みを見つけた手 */
export type CueKind = 'check' | 'decisive' | 'mate'

export interface BattleMood {
  readonly mood: Mood
  /** いまの手で出すカットイン。同じ種類でも、出すたびに別のオブジェクトにする */
  readonly cue: { readonly kind: CueKind } | null
  /** この対局で出したカットインと、出した手数 */
  readonly shown: readonly { readonly kind: CueKind; readonly ply: number }[]
}

export const CALM: BattleMood = { mood: 'neutral', cue: null, shown: [] }

/** 表情を変える点。銀 1 枚ほどの差。形勢を教えすぎないよう、小さな差では変えない */
const TURN = 600
/** 一度変えた表情を戻す点。境目で何度も変わらないよう、TURN より小さくする */
const SETTLE = 300
/** 大きく優勢とする点（角 1 枚ほど） */
const DECISIVE = 1000
/** これより上は、詰みまで読み切った点 */
const MATE_FOUND = MATE_SCORE - 1000

const MAX_CUES = 3
const MAX_OF: Readonly<Record<CueKind, number>> = { check: 2, decisive: 1, mate: 1 }
/** 続けて出さないために、間に挟む手数。詰みは待たない */
const CUE_GAP = 8

function moodOf(last: Mood, score: number, wasInCheck: boolean): Mood {
  if (score >= MATE_FOUND) return 'joy'
  if (wasInCheck) return 'anger'
  if (score >= (last === 'fun' ? SETTLE : TURN)) return 'fun'
  if (score <= (last === 'sorrow' ? -SETTLE : -TURN)) return 'sorrow'
  return 'neutral'
}

function cueOf(
  { shown }: BattleMood,
  score: number | null,
  givesCheck: boolean,
  ply: number
): CueKind | null {
  if (shown.length >= MAX_CUES) return null
  const rested = shown.every((cue) => ply - cue.ply >= CUE_GAP)
  const allowed = (kind: CueKind) =>
    (rested || kind === 'mate') && shown.filter((cue) => cue.kind === kind).length < MAX_OF[kind]
  if (score !== null && score >= MATE_FOUND && allowed('mate')) return 'mate'
  if (score !== null && score >= DECISIVE && score < MATE_FOUND && allowed('decisive'))
    return 'decisive'
  return givesCheck && allowed('check') ? 'check' : null
}

export interface CpuMoveOutcome {
  /** CPU の側から見た読みの点。読めなかったときは null（表情は変えない） */
  readonly score: number | null
  /** 指す前に、CPU が王手をかけられていた */
  readonly wasInCheck: boolean
  /** 指した手が王手になった */
  readonly givesCheck: boolean
  /** 指した後の手数 */
  readonly ply: number
}

/** CPU が 1 手指した後の、表情とカットイン */
export function afterCpuMove(
  last: BattleMood,
  { score, wasInCheck, givesCheck, ply }: CpuMoveOutcome
): BattleMood {
  const kind = cueOf(last, score, givesCheck, ply)
  return {
    mood: score === null ? last.mood : moodOf(last.mood, score, wasInCheck),
    cue: kind && { kind },
    shown: kind ? [...last.shown, { kind, ply }] : last.shown
  }
}

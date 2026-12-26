/** 動画の撮り直しを判断するためのマニフェスト */
import { createHash } from 'node:crypto'
import { GUIDE_VIDEO_SIZE, GUIDE_VIDEO_STEP_PAUSE, GUIDE_VIEWPORT } from '../../src/guide/config'
import type { GuideVideo, GuideVoiceSettings } from '../../src/guide/types'
import { ACCENT_FIRST_HEADS } from '../../src/guide/pronunciation'
import { CAMERA_DESIGN, type TimelineCamera } from './camera'
import { CAPTION_DESIGN } from './caption'
import { CHANNEL_TOLERANCE, NOISE_PIXELS } from './compare'
import type { VideoKind } from './encode'
import { TELOP_DESIGN } from './telop'
import { MARK_DESIGN } from './video-overlay'

/** 録画の見た目や変換の設定を変えたら上げる */
export const RECORDER_VERSION = 4

/**
 * キーフレームの比較で、色の差がこの値以下の画素は数えない。
 * 成りのダイアログの背後の半透明の影は、手元と CI で色が 1〜2 段階違って描かれ、
 * 1 段階の差も数えると 8,000 画素ほど違うと判定されてしまうため（3 段階以上の差は 36 画素だった）
 */
export const KEYFRAME_CHANNEL_TOLERANCE = CHANNEL_TOLERANCE

/** 効果音の種類（'none' は記録しない） */
export type RecordedSfx = 'click' | 'success'

/** 録画したタイムラインの 1 手順。時刻は動画の先頭（切り出し後）を 0 としたミリ秒 */
export interface TimelineStep {
  chapter: number
  index: number
  startMs: number
  actionMs: number
  /** 読み上げの音声（台本があるとき） */
  voice?: { startMs: number; durationMs: number }
  /** 効果音の種類と、鳴らす時刻 */
  sfx?: RecordedSfx
  sfxMs?: number
  /** この手順の開始で記録したカメラの動き（startMs はこの手順の startMs） */
  camera?: TimelineCamera
  /** クリックの手順で、カーソルが動き出した時刻（カメラがあるときだけ記録する） */
  cursorMs?: number
}

export interface Manifest {
  version: number
  definitionHash: string
  /** 操作・間・テロップ・カメラ・字幕の文の構造のハッシュ（--audio-only でやり直せるかの判定に使う）。古いマニフェストにはない */
  structureHash?: string
  /** 入力の指紋（画面の指紋 ＋ 動画の定義のハッシュ）。同じなら録画しない（fingerprint.ts）。古いマニフェストにはない */
  inputFingerprint?: string
  keyframes: number
  durationSeconds: number
  /** 録画の開始のずれ（ミリ秒）。切り出しの開始は readyMs + offsetMs */
  offsetMs: number
  /** 時刻は動画の先頭（切り出し後）を 0 としたミリ秒 */
  timeline: {
    chapters: { title: string; startMs: number }[]
    steps: TimelineStep[]
  }
}

/** テロップを 1 つでも使う動画か */
const hasTelop = (video: GuideVideo) =>
  video.chapters.some((chapter) => chapter.steps.some((step) => step.telop !== undefined))

/** 字幕（narration）を 1 つでも使う動画か。字幕は動画に焼き込む */
const hasCaption = (video: GuideVideo) =>
  video.chapters.some((chapter) => chapter.steps.some((step) => step.narration !== undefined))

/** カメラを 1 つでも使う動画か */
const hasCamera = (video: GuideVideo) =>
  video.chapters.some((chapter) => chapter.steps.some((step) => step.camera !== undefined))

/** 赤枠を 1 つでも使う動画か */
const hasMarks = (video: GuideVideo) =>
  video.chapters.some((chapter) => chapter.steps.some((step) => step.marks !== undefined))

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canonical(v)])
    )
  }
  return value
}

/** 動画の定義のほかに、作り直しの判断に入れるもの */
export interface HashEnvironment {
  voice: GuideVoiceSettings
  /** 読みの辞書（PRONUNCIATION） */
  pronunciation: readonly (readonly [string, string])[]
  /** VOICEVOX エンジンの版（/version） */
  engineVersion: string
}

export function definitionHash(
  video: GuideVideo,
  environment: HashEnvironment,
  telopDesign: object = TELOP_DESIGN,
  cameraDesign: object = CAMERA_DESIGN,
  captionDesign: object = CAPTION_DESIGN
): string {
  const json = JSON.stringify(
    canonical({
      video,
      telopDesign: hasTelop(video) ? telopDesign : undefined,
      cameraDesign: hasCamera(video) ? cameraDesign : undefined,
      captionDesign: hasCaption(video) ? captionDesign : undefined,
      markDesign: hasMarks(video) ? MARK_DESIGN : undefined,
      recorderVersion: RECORDER_VERSION,
      stepPause: GUIDE_VIDEO_STEP_PAUSE,
      size: GUIDE_VIDEO_SIZE,
      viewport: GUIDE_VIEWPORT,
      voice: environment.voice,
      pronunciation: environment.pronunciation,
      accentFirstHeads: ACCENT_FIRST_HEADS,
      engineVersion: environment.engineVersion
    })
  )
  return createHash('sha256').update(json).digest('hex')
}

/**
 * チャプターの題名を除いた構造のハッシュ。字幕の文（narration）は動画に焼き込むため含む。
 * これが同じなら、題名だけの変更や、読み上げの設定の変更で、録画し直さずに読み上げと合成だけやり直せる
 */
export function structureHash(
  video: GuideVideo,
  telopDesign: object = TELOP_DESIGN,
  cameraDesign: object = CAMERA_DESIGN,
  captionDesign: object = CAPTION_DESIGN
): string {
  const structure = {
    ...video,
    chapters: video.chapters.map((chapter) => ({ steps: chapter.steps }))
  }
  const json = JSON.stringify(
    canonical({
      video: structure,
      telopDesign: hasTelop(video) ? telopDesign : undefined,
      cameraDesign: hasCamera(video) ? cameraDesign : undefined,
      captionDesign: hasCaption(video) ? captionDesign : undefined,
      markDesign: hasMarks(video) ? MARK_DESIGN : undefined,
      recorderVersion: RECORDER_VERSION,
      stepPause: GUIDE_VIDEO_STEP_PAUSE,
      size: GUIDE_VIDEO_SIZE,
      viewport: GUIDE_VIEWPORT
    })
  )
  return createHash('sha256').update(json).digest('hex')
}

/** 動画の入力の指紋。画面（appFingerprint）か動画の定義（definitionHash）が変われば変わる */
export function videoInputFingerprint(appHash: string, definition: string): string {
  return createHash('sha256')
    .update(JSON.stringify({ app: appHash, definition }))
    .digest('hex')
}

/**
 * 録画せずに前回の動画を残せるか。動画があり、入力の指紋が同じときだけ（all なら必ず録画する）。
 * 戦法の動画は、画面が変わっても、定義（指し手・本文・読み上げの設定）が同じなら残す。
 * 20 本を画面の変更のたびに録り直すと、CI が 30 分ほど延び、見た目が変わるたびに約 80MB 増えるため（#150）
 */
export function canSkipRecording(input: {
  kind: VideoKind
  previous: Manifest | null
  nextDefinition: string
  nextInput: string
  videoExists: boolean
  all: boolean
}): boolean {
  const { kind, previous, nextDefinition, nextInput, videoExists, all } = input
  if (all || !videoExists || previous === null) return false
  return kind === 'tactic'
    ? previous.definitionHash === nextDefinition
    : previous.inputFingerprint === nextInput
}

export function decideUpdate(input: {
  previous: Manifest | null
  nextHash: string
  /** 前回のキーフレームとの違う画素数。枚数が違うなど比べられないときは null */
  keyframeDiffs: number[] | null
  videoExists: boolean
}): { action: 'keep' | 'replace'; reason: string } {
  const { previous, nextHash, keyframeDiffs, videoExists } = input
  if (previous === null) return { action: 'replace', reason: '前回のマニフェストがありません' }
  if (!videoExists) return { action: 'replace', reason: '動画ファイルがありません' }
  if (previous.definitionHash !== nextHash) {
    return { action: 'replace', reason: '動画の定義が変わりました' }
  }
  if (keyframeDiffs === null) {
    return { action: 'replace', reason: 'キーフレームの枚数が変わりました' }
  }
  const changed = keyframeDiffs.findIndex((diff) => diff > NOISE_PIXELS)
  if (changed >= 0) {
    return { action: 'replace', reason: `キーフレーム ${changed + 1} 枚目の画面が変わりました` }
  }
  return { action: 'keep', reason: '変更なし' }
}

/**
 * 1 本の動画で撮るキーフレームの枚数。最初の画面（最初の手順の前）の 1 枚と、各手順のあとの 1 枚ずつ。
 * 最初の画面がないと、開始ダイアログのような、最初の手順で閉じる画面の変化を検出できない
 */
/**
 * その手順のあとでキーフレームを撮るか。遊び方の動画は全部の手順。
 * 戦法の動画（id が tactic-）はクリックが多いので、各チャプターの最後の手順（場面の局面）だけにする（#70。
 * 途中の局面は、場面の局面と指し手が同じなら同じになる）
 */
export function isKeyframeStep(
  video: GuideVideo,
  chapterIndex: number,
  stepIndex: number
): boolean {
  if (!video.id.startsWith('tactic-')) return true
  return stepIndex === video.chapters[chapterIndex].steps.length - 1
}

export function keyframeCount(video: GuideVideo): number {
  return (
    1 +
    video.chapters.reduce(
      (sum, chapter, c) => sum + chapter.steps.filter((_, s) => isKeyframeStep(video, c, s)).length,
      0
    )
  )
}

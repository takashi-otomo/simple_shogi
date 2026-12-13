/** 動画の撮り直しを判断するためのマニフェスト */
import { createHash } from 'node:crypto'
import {
  GUIDE_VIDEO_SIZE,
  GUIDE_VIDEO_STEP_PAUSE,
  GUIDE_VIEWPORT,
  type GuideVideo
} from '../../src/guide/types'
import { NOISE_PIXELS } from './compare'

/** 録画の見た目や変換の設定を変えたら上げる */
export const RECORDER_VERSION = 2

/**
 * キーフレームの比較で、色の差がこの値以下の画素は数えない。
 * 成りのダイアログの背後の半透明の影は、手元と CI で色が 1〜2 段階違って描かれ、
 * 1 段階の差も数えると 8,000 画素ほど違うと判定されてしまうため（3 段階以上の差は 36 画素だった）
 */
export const KEYFRAME_CHANNEL_TOLERANCE = 2

export interface Manifest {
  version: number
  definitionHash: string
  keyframes: number
  durationSeconds: number
  /** 時刻は動画の先頭（切り出し後）を 0 としたミリ秒 */
  timeline: {
    chapters: { title: string; startMs: number }[]
    steps: { chapter: number; index: number; startMs: number; actionMs: number }[]
  }
}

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

export function definitionHash(video: GuideVideo): string {
  const json = JSON.stringify(
    canonical({
      video,
      recorderVersion: RECORDER_VERSION,
      stepPause: GUIDE_VIDEO_STEP_PAUSE,
      size: GUIDE_VIDEO_SIZE,
      viewport: GUIDE_VIEWPORT
    })
  )
  return createHash('sha256').update(json).digest('hex')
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

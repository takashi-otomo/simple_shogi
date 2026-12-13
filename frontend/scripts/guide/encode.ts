/** 録画した WebM を、ガイドに載せる MP4 に変換して検査する */
import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { GUIDE_VIDEO_SIZE } from '../../src/guide/types'

const execFileAsync = promisify(execFile)

const FFMPEG_MISSING =
  'ffmpeg が見つかりません。docker-compose --profile guide で実行するか、ffmpeg を入れてください'

export const MIN_SECONDS = 3
export const MAX_SECONDS = 40
export const MAX_BYTES = 2_000_000

export interface VideoProbe {
  width: number
  height: number
  codec: string
  pixFmt: string
  durationSeconds: number
  sizeBytes: number
  chapters: number
}

export function buildEncodeArgs({
  input,
  output,
  startSeconds,
  metadata
}: {
  input: string
  output: string
  startSeconds: number
  /** チャプターを書いた FFMETADATA ファイルのパス */
  metadata?: string
}): string[] {
  return [
    '-y',
    '-v',
    'error',
    '-ss',
    startSeconds.toFixed(3),
    '-i',
    input,
    ...(metadata
      ? ['-i', metadata, '-map', '0:v', '-map_metadata', '1', '-map_chapters', '1']
      : []),
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    '28',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    output
  ]
}

const isMissing = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT'

export async function encodeVideo(args: {
  input: string
  output: string
  startSeconds: number
  metadata?: string
}): Promise<void> {
  try {
    await execFileAsync('ffmpeg', buildEncodeArgs(args))
  } catch (error) {
    if (isMissing(error)) throw new Error(FFMPEG_MISSING, { cause: error })
    throw error
  }
}

export async function probeVideo(path: string): Promise<VideoProbe> {
  let stdout: string
  try {
    ;({ stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=codec_name,width,height,pix_fmt:format=duration',
      '-show_chapters',
      '-of',
      'json',
      path
    ]))
  } catch (error) {
    if (isMissing(error)) throw new Error(FFMPEG_MISSING, { cause: error })
    throw error
  }
  const info = JSON.parse(stdout) as {
    streams?: { codec_name?: string; width?: number; height?: number; pix_fmt?: string }[]
    format?: { duration?: string }
    chapters?: unknown[]
  }
  const stream = info.streams?.[0]
  if (!stream) throw new Error(`${path} に映像がありません`)
  return {
    width: stream.width ?? 0,
    height: stream.height ?? 0,
    codec: stream.codec_name ?? '',
    pixFmt: stream.pix_fmt ?? '',
    durationSeconds: Number(info.format?.duration ?? 0),
    sizeBytes: (await stat(path)).size,
    chapters: info.chapters?.length ?? 0
  }
}

/** 基準を外れた点を日本語の文で返す。空なら合格 */
export function checkVideoSpec(probe: VideoProbe, expected?: { chapters: number }): string[] {
  const problems: string[] = []
  if (probe.codec !== 'h264') problems.push(`コーデックが h264 ではありません（${probe.codec}）`)
  if (probe.pixFmt !== 'yuv420p')
    problems.push(`pix_fmt が yuv420p ではありません（${probe.pixFmt}）`)
  if (probe.width !== GUIDE_VIDEO_SIZE.width || probe.height !== GUIDE_VIDEO_SIZE.height) {
    problems.push(
      `大きさが ${GUIDE_VIDEO_SIZE.width}×${GUIDE_VIDEO_SIZE.height} ではありません（${probe.width}×${probe.height}）`
    )
  }
  if (probe.durationSeconds < MIN_SECONDS || probe.durationSeconds > MAX_SECONDS) {
    problems.push(
      `長さが ${MIN_SECONDS}〜${MAX_SECONDS} 秒の範囲外です（${probe.durationSeconds.toFixed(1)} 秒）`
    )
  }
  if (probe.sizeBytes > MAX_BYTES) {
    problems.push(`ファイルが ${MAX_BYTES} バイトを超えています（${probe.sizeBytes} バイト）`)
  }
  if (expected && probe.chapters !== expected.chapters) {
    problems.push(`チャプターの数が ${expected.chapters} ではありません（${probe.chapters}）`)
  }
  return problems
}

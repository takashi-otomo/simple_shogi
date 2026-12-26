/** 録画した WebM を、ガイドに載せる MP4 に変換して検査する */
import { execFile } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { GUIDE_TELOP_FADE_SECONDS, GUIDE_VIDEO_SIZE } from '../../src/guide/config'
import { buildCameraFilter, type TimelineCamera } from './camera'
import type { SfxKind } from './sfx'
import type { TimelineStep } from './video-manifest'

const execFileAsync = promisify(execFile)

const FFMPEG_MISSING =
  'ffmpeg が見つかりません。docker-compose --profile guide で実行するか、ffmpeg を入れてください'

export const MIN_SECONDS = 3
export const MAX_SECONDS = 40
export const MAX_BYTES = 2_000_000
/** 戦法の動画（場面の本文を読み上げるので長い）の基準（#70。画質は保ち、長さと容量を広げる） */
export const TACTIC_MAX_SECONDS = 180
export const TACTIC_MAX_BYTES = 6_000_000

/** 動画の種類。戦法の動画は id が tactic- で始まる */
export type VideoKind = 'operation' | 'tactic'
export const videoKindOf = (id: string): VideoKind =>
  id.startsWith('tactic-') ? 'tactic' : 'operation'
/** 画質（CRF。大きいほど小さく粗い）。戦法の動画が上限を超えたら、見た目に差のなかった 30 でやり直す（#151） */
const CRF = 28
const TACTIC_RETRY_CRF = 30
/** 変換した動画が大きすぎて、画質を下げてやり直すときの CRF。やり直さなくてよければ null */
export const retryCrf = (kind: VideoKind, sizeBytes: number): number | null =>
  kind === 'tactic' && sizeBytes > TACTIC_MAX_BYTES ? TACTIC_RETRY_CRF : null
/** 目標のラウドネス（LUFS）と、許す幅 */
export const TARGET_LUFS = -16
export const LUFS_TOLERANCE = 1.5
const LOUDNORM = `loudnorm=I=${TARGET_LUFS}:TP=-1.5:LRA=11`

export interface VideoProbe {
  width: number
  height: number
  codec: string
  pixFmt: string
  durationSeconds: number
  sizeBytes: number
  chapters: number
  /** 音声のコーデック。音声がなければ空 */
  audioCodec: string
  /** 統合ラウドネス（LUFS）。測っていなければ null */
  loudnessLufs: number | null
}

/** 映像に重ねるテロップ 1 つ（PNG と、画面の左上からの位置、表示する区間） */
export interface EncodeTelop {
  path: string
  x: number
  y: number
  startSeconds: number
  endSeconds: number
}

/** 映像に重ねる字幕 1 つ（PNG と、画面の左上からの位置、表示する区間）。フェードなし */
export interface EncodeCaption {
  path: string
  x: number
  y: number
  startSeconds: number
  endSeconds: number
}

/** 字幕の PNG を、表示する区間だけ（enable）、映像に順に overlay する filter_complex。最後の出力は last */
function buildCaptionGraph(
  captions: EncodeCaption[],
  firstInput: number,
  source: string,
  last: string
): string {
  const chains = captions.map((_, n) => `[${firstInput + n}:v]format=rgba[c${n}]`)
  const overlays = captions.map((caption, n) => {
    const from = n === 0 ? source : `[p${n - 1}]`
    const to = n === captions.length - 1 ? last : `[p${n}]`
    return (
      `${from}[c${n}]overlay=x=${caption.x}:y=${caption.y}` +
      `:enable='between(t,${caption.startSeconds.toFixed(3)},${caption.endSeconds.toFixed(3)})'` +
      `:eof_action=pass${to}`
    )
  })
  return [...chains, ...overlays].join(';')
}

/** テロップの PNG を、フェードをかけて開始時刻に置き、映像に順に overlay する filter_complex */
function buildTelopGraph(telops: EncodeTelop[], firstInput: number, source: string): string {
  const fade = GUIDE_TELOP_FADE_SECONDS
  const chains = telops.map((telop, n) => {
    const length = telop.endSeconds - telop.startSeconds
    return (
      `[${firstInput + n}:v]format=rgba,fade=in:st=0:d=${fade}:alpha=1,` +
      `fade=out:st=${(length - fade).toFixed(3)}:d=${fade}:alpha=1,` +
      `setpts=PTS+${telop.startSeconds.toFixed(3)}/TB[t${n}]`
    )
  })
  const overlays = telops.map((telop, n) => {
    const from = n === 0 ? source : `[o${n - 1}]`
    const to = n === telops.length - 1 ? '[v]' : `[o${n}]`
    return `${from}[t${n}]overlay=x=${telop.x}:y=${telop.y}:eof_action=pass${to}`
  })
  return [...chains, ...overlays].join(';')
}

export function buildEncodeArgs({
  input,
  output,
  startSeconds,
  metadata,
  audio,
  telops = [],
  cameras = [],
  captions = [],
  crf = CRF
}: {
  input: string
  output: string
  startSeconds: number
  /** チャプターを書いた FFMETADATA ファイルのパス */
  metadata?: string
  /** 動画の先頭に合わせて作った音声（WAV）。入力の順は 動画・字幕の PNG・テロップの PNG・音声・metadata */
  audio?: string
  /** 映像に焼き込むテロップ。時刻は切り出し後の動画の先頭が 0 */
  telops?: EncodeTelop[]
  /** 映像を切り抜いて拡大するカメラの動き。ズームのあとにテロップを重ねる。省く・空なら何もしない */
  cameras?: TimelineCamera[]
  /** 映像に焼き込む字幕。重ねる順は カメラ → 字幕 → テロップ。時刻は切り出し後の動画の先頭が 0 */
  captions?: EncodeCaption[]
  crf?: number
}): string[] {
  const telopIndex = 1 + captions.length
  const audioIndex = telopIndex + telops.length
  const metadataIndex = audioIndex + (audio ? 1 : 0)
  const hasTelops = telops.length > 0
  const hasCaptions = captions.length > 0
  const hasCameras = cameras.length > 0
  // 映像は カメラ → 字幕 → テロップ の順に重ねる。段の出力のラベルは、次の段があれば中間、なければ [v]
  const parts: string[] = []
  let source = '[0:v]'
  if (hasCameras) {
    const out = hasCaptions || hasTelops ? '[z]' : '[v]'
    parts.push(`[0:v]${buildCameraFilter(cameras)}${out}`)
    source = out
  }
  if (hasCaptions) {
    const out = hasTelops ? '[k]' : '[v]'
    parts.push(buildCaptionGraph(captions, 1, source, out))
    source = out
  }
  if (hasTelops) parts.push(buildTelopGraph(telops, telopIndex, source))
  const graph = parts.join(';')
  const hasGraph = graph !== ''
  return [
    '-y',
    '-v',
    'error',
    // -ss は直後の入力（録画）だけにかかる
    '-ss',
    startSeconds.toFixed(3),
    '-i',
    input,
    ...captions.flatMap((caption) => [
      '-loop',
      '1',
      '-t',
      caption.endSeconds.toFixed(3),
      '-i',
      caption.path
    ]),
    ...telops.flatMap((telop) => [
      '-loop',
      '1',
      '-t',
      (telop.endSeconds - telop.startSeconds).toFixed(3),
      '-i',
      telop.path
    ]),
    ...(audio ? ['-i', audio] : []),
    ...(metadata ? ['-i', metadata] : []),
    ...(hasGraph ? ['-filter_complex', graph] : []),
    ...(audio || metadata || hasGraph ? ['-map', hasGraph ? '[v]' : '0:v'] : []),
    ...(audio ? ['-map', `${audioIndex}:a`] : []),
    ...(metadata
      ? ['-map_metadata', String(metadataIndex), '-map_chapters', String(metadataIndex)]
      : []),
    ...(audio ? ['-c:a', 'aac', '-b:a', '96k', '-ar', '48000', '-ac', '1'] : ['-an']),
    '-c:v',
    'libx264',
    '-preset',
    'medium',
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    output
  ]
}

/** 今の MP4 の映像をコピーし、音声とチャプターだけ作り直す（入力の順は 動画・音声・metadata） */
export function buildRemuxArgs({
  video,
  audio,
  metadata,
  output
}: {
  video: string
  audio: string
  metadata: string
  output: string
}): string[] {
  return [
    '-y',
    '-v',
    'error',
    '-i',
    video,
    '-i',
    audio,
    '-i',
    metadata,
    '-map',
    '0:v',
    '-map',
    '1:a',
    '-map_metadata',
    '2',
    '-map_chapters',
    '2',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-movflags',
    '+faststart',
    output
  ]
}

export interface MixInput {
  path: string
  delayMs: number
  volume: number
}

/** タイムラインから、混ぜる音（読み上げと効果音）の一覧を作る */
export function buildMixInputs(
  steps: TimelineStep[],
  options: {
    voicePath: (chapter: number, index: number) => string
    sfxPaths: Record<SfxKind, string>
    sfxVolume: number
  }
): MixInput[] {
  return steps.flatMap((step) => [
    ...(step.voice
      ? [
          {
            path: options.voicePath(step.chapter, step.index),
            delayMs: step.voice.startMs,
            volume: 1
          }
        ]
      : []),
    ...(step.sfx && step.sfxMs !== undefined
      ? [{ path: options.sfxPaths[step.sfx], delayMs: step.sfxMs, volume: options.sfxVolume }]
      : [])
  ])
}

/** 音を adelay で置いて amix（normalize=0）で混ぜ、動画の長さに合わせた 48kHz モノラルの WAV にする */
export function buildMixArgs({
  inputs,
  durationSeconds,
  output
}: {
  inputs: MixInput[]
  durationSeconds: number
  output: string
}): string[] {
  if (inputs.length === 0) throw new Error('混ぜる音の入力がありません')
  const chains = inputs.map(
    (input, n) =>
      `[${n}:a]aresample=48000,aformat=channel_layouts=mono,` +
      `adelay=${Math.round(input.delayMs)}:all=1,volume=${input.volume}[a${n}]`
  )
  const labels = inputs.map((_, n) => `[a${n}]`).join('')
  const graph = `${chains.join(';')};${labels}amix=inputs=${inputs.length}:normalize=0:duration=longest,apad[mix]`
  return [
    '-y',
    '-v',
    'error',
    ...inputs.flatMap((input) => ['-i', input.path]),
    '-filter_complex',
    graph,
    '-map',
    '[mix]',
    '-t',
    durationSeconds.toFixed(3),
    '-ar',
    '48000',
    '-ac',
    '1',
    '-c:a',
    'pcm_f32le',
    output
  ]
}

export interface LoudnormMeasurement {
  input_i: string
  input_tp: string
  input_lra: string
  input_thresh: string
  target_offset: string
}

/** 1 回目: loudnorm で音を測る（結果は標準エラーに JSON で出る） */
export function buildLoudnormMeasureArgs(input: string): string[] {
  return [
    '-hide_banner',
    '-nostats',
    '-i',
    input,
    '-vn',
    '-af',
    `${LOUDNORM}:print_format=json`,
    '-f',
    'null',
    '-'
  ]
}

/** 2 回目: 1 回目の測定値を渡して、線形に -16 LUFS へそろえる */
export function buildLoudnormApplyArgs(
  input: string,
  output: string,
  measured: LoudnormMeasurement
): string[] {
  return [
    '-y',
    '-v',
    'error',
    '-i',
    input,
    '-af',
    `${LOUDNORM}:measured_I=${measured.input_i}:measured_TP=${measured.input_tp}` +
      `:measured_LRA=${measured.input_lra}:measured_thresh=${measured.input_thresh}` +
      `:offset=${measured.target_offset}:linear=true`,
    '-ar',
    '48000',
    '-ac',
    '1',
    '-c:a',
    'pcm_s16le',
    output
  ]
}

/** FFmpeg の出力から、loudnorm が出した最後の JSON を取り出す */
export function parseLoudnormJson(output: string): LoudnormMeasurement {
  const matches = output.match(/\{[^{}]*\}/g)
  const text = matches?.at(-1)
  if (!text) throw new Error('ラウドネスの測定結果（JSON）が見つかりません')
  const json = JSON.parse(text) as Partial<LoudnormMeasurement>
  const keys = ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset'] as const
  for (const key of keys) {
    if (json[key] === undefined) throw new Error(`ラウドネスの測定結果に ${key} がありません`)
  }
  if (!Number.isFinite(Number(json.input_i))) {
    throw new Error('音が無音のため、ラウドネスを測れません')
  }
  return json as LoudnormMeasurement
}

const isMissing = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT'

async function runFfmpeg(args: string[]): Promise<{ stdout: string; stderr: string }> {
  try {
    return await execFileAsync('ffmpeg', args, { maxBuffer: 64 * 1024 * 1024 })
  } catch (error) {
    if (isMissing(error)) throw new Error(FFMPEG_MISSING, { cause: error })
    throw error
  }
}

export async function remuxWithAudio(args: Parameters<typeof buildRemuxArgs>[0]): Promise<void> {
  await runFfmpeg(buildRemuxArgs(args))
}

export async function encodeVideo(args: Parameters<typeof buildEncodeArgs>[0]): Promise<void> {
  await runFfmpeg(buildEncodeArgs(args))
}

/** 音を混ぜ、2 パスの loudnorm で -16 LUFS にそろえた WAV を作る（途中の WAV は mixPath に置く） */
export async function mixAndNormalize(args: {
  inputs: MixInput[]
  durationSeconds: number
  mixPath: string
  output: string
}): Promise<void> {
  await runFfmpeg(
    buildMixArgs({
      inputs: args.inputs,
      durationSeconds: args.durationSeconds,
      output: args.mixPath
    })
  )
  const { stderr } = await runFfmpeg(buildLoudnormMeasureArgs(args.mixPath))
  const measured = parseLoudnormJson(stderr)
  await runFfmpeg(buildLoudnormApplyArgs(args.mixPath, args.output, measured))
}

/** 完成した動画（または音声）の統合ラウドネス（LUFS）を測る */
export async function measureLoudness(path: string): Promise<number> {
  const { stderr } = await runFfmpeg(buildLoudnormMeasureArgs(path))
  return Number(parseLoudnormJson(stderr).input_i)
}

export async function probeVideo(path: string): Promise<VideoProbe> {
  let stdout: string
  try {
    ;({ stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,width,height,pix_fmt:format=duration',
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
    streams?: {
      codec_type?: string
      codec_name?: string
      width?: number
      height?: number
      pix_fmt?: string
    }[]
    format?: { duration?: string }
    chapters?: unknown[]
  }
  const stream = info.streams?.find((st) => st.codec_type === 'video')
  const audio = info.streams?.find((st) => st.codec_type === 'audio')
  if (!stream) throw new Error(`${path} に映像がありません`)
  return {
    width: stream.width ?? 0,
    height: stream.height ?? 0,
    codec: stream.codec_name ?? '',
    pixFmt: stream.pix_fmt ?? '',
    durationSeconds: Number(info.format?.duration ?? 0),
    sizeBytes: (await stat(path)).size,
    chapters: info.chapters?.length ?? 0,
    audioCodec: audio?.codec_name ?? '',
    loudnessLufs: null
  }
}

/** 基準を外れた点を日本語の文で返す。空なら合格 */
export function checkVideoSpec(
  probe: VideoProbe,
  expected?: { chapters?: number; kind?: VideoKind }
): string[] {
  const problems: string[] = []
  const tactic = expected?.kind === 'tactic'
  const maxSeconds = tactic ? TACTIC_MAX_SECONDS : MAX_SECONDS
  const maxBytes = tactic ? TACTIC_MAX_BYTES : MAX_BYTES
  if (probe.codec !== 'h264') problems.push(`コーデックが h264 ではありません（${probe.codec}）`)
  if (probe.pixFmt !== 'yuv420p')
    problems.push(`pix_fmt が yuv420p ではありません（${probe.pixFmt}）`)
  if (probe.width !== GUIDE_VIDEO_SIZE.width || probe.height !== GUIDE_VIDEO_SIZE.height) {
    problems.push(
      `大きさが ${GUIDE_VIDEO_SIZE.width}×${GUIDE_VIDEO_SIZE.height} ではありません（${probe.width}×${probe.height}）`
    )
  }
  if (probe.durationSeconds < MIN_SECONDS || probe.durationSeconds > maxSeconds) {
    problems.push(
      `長さが ${MIN_SECONDS}〜${maxSeconds} 秒の範囲外です（${probe.durationSeconds.toFixed(1)} 秒）`
    )
  }
  if (probe.sizeBytes > maxBytes) {
    problems.push(`ファイルが ${maxBytes} バイトを超えています（${probe.sizeBytes} バイト）`)
  }
  if (probe.audioCodec !== 'aac') {
    problems.push(`音声が AAC ではありません（${probe.audioCodec || '音声なし'}）`)
  }
  if (probe.loudnessLufs === null || !Number.isFinite(probe.loudnessLufs)) {
    problems.push('ラウドネスを測れていません')
  } else if (Math.abs(probe.loudnessLufs - TARGET_LUFS) > LUFS_TOLERANCE) {
    problems.push(
      `ラウドネスが ${TARGET_LUFS}±${LUFS_TOLERANCE} LUFS の範囲外です（${probe.loudnessLufs.toFixed(1)} LUFS）`
    )
  }
  if (expected?.chapters !== undefined && probe.chapters !== expected.chapters) {
    problems.push(`チャプターの数が ${expected.chapters} ではありません（${probe.chapters}）`)
  }
  return problems
}

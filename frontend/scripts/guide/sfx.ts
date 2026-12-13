/** 効果音を外部の素材なしで、FFmpeg の aevalsrc で作る */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const SFX_KINDS = ['click', 'success'] as const
export type SfxKind = (typeof SFX_KINDS)[number]

export const SFX_SAMPLE_RATE = 48000

/** aevalsrc の式と長さ（秒）。式のカンマがフィルターの区切りと取り違えられないよう、引用符で囲む */
const SOURCES: Record<SfxKind, { expr: string; seconds: number }> = {
  // 1800Hz の正弦波を指数で減衰させた「コッ」
  click: { expr: '0.8*exp(-60*t)*sin(2*PI*1800*t)', seconds: 0.08 },
  // 880Hz → 1320Hz の 2 音（各 0.12 秒）の上昇音
  success: {
    expr:
      'lt(t,0.12)*0.5*exp(-12*t)*sin(2*PI*880*t)' +
      '+gte(t,0.12)*0.5*exp(-12*(t-0.12))*sin(2*PI*1320*(t-0.12))',
    seconds: 0.24
  }
}

export function buildSfxArgs(kind: SfxKind, output: string): string[] {
  const { expr, seconds } = SOURCES[kind]
  return [
    '-y',
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    `aevalsrc='${expr}':s=${SFX_SAMPLE_RATE}:d=${seconds}`,
    '-ar',
    String(SFX_SAMPLE_RATE),
    '-ac',
    '1',
    '-c:a',
    'pcm_s16le',
    output
  ]
}

/** 効果音の WAV を作る */
export async function createSfx(kind: SfxKind, output: string): Promise<void> {
  await execFileAsync('ffmpeg', buildSfxArgs(kind, output))
}

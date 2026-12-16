/** VOICEVOX エンジンで読み上げを合成する（fetch は Node 標準のものを使う） */
import type { GuideVoiceSettings } from '../../src/guide/types'
import { accentOf } from '../../src/guide/pronunciation'

export const DEFAULT_VOICEVOX_URL = 'http://127.0.0.1:50021'

/** 接続先。環境変数 VOICEVOX_URL があればそれを使う */
export const voicevoxUrl = (): string => process.env.VOICEVOX_URL ?? DEFAULT_VOICEVOX_URL

export type SynthesisVoice = Pick<
  GuideVoiceSettings,
  'styleId' | 'speedScale' | 'intonationScale' | 'pitchScale' | 'volumeScale'
>

const trimSlash = (url: string) => url.replace(/\/+$/, '')
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** `/version` の応答（例 "0.26.2"）から版の文字列を取り出す */
export async function engineVersion(url: string): Promise<string> {
  const response = await fetch(`${trimSlash(url)}/version`, undefined)
  if (!response.ok) {
    throw new Error(`VOICEVOX エンジンの版を取得できませんでした（HTTP ${response.status}）`)
  }
  const version: unknown = await response.json()
  return String(version)
}

/** エンジンが応答するまで待つ。タイムアウトしたら起動方法を示すエラーにする */
export async function waitForEngine(
  url: string,
  timeoutMs = 120_000,
  intervalMs = 1000
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      await engineVersion(url)
      return
    } catch {
      if (Date.now() >= deadline) break
      await sleep(intervalMs)
    }
  }
  throw new Error(
    `VOICEVOX エンジン（${url}）に接続できません。docker-compose --profile guide で起動しているか確かめてください`
  )
}

/** 文を合成して WAV（24kHz モノラル 16bit）を返す */
export async function synthesize(
  url: string,
  text: string,
  voice: SynthesisVoice
): Promise<Buffer> {
  const base = trimSlash(url)
  const speaker = String(voice.styleId)
  const queryUrl = `${base}/audio_query?${new URLSearchParams({ text, speaker }).toString()}`
  const queryResponse = await fetch(queryUrl, { method: 'POST' })
  if (!queryResponse.ok) {
    throw new Error(
      `読み上げの準備（audio_query）に失敗しました（HTTP ${queryResponse.status}）: ${text}`
    )
  }
  const query = (await queryResponse.json()) as Record<string, unknown> & {
    accent_phrases?: { moras: { text: string }[]; accent: number }[]
  }
  // マスの読みなどは、アクセントを決まりで直す（pronunciation.ts の ACCENT_FIRST_HEADS）
  for (const phrase of query.accent_phrases ?? []) {
    phrase.accent = accentOf(phrase.moras.map((m) => m.text).join(''), phrase.accent)
  }
  query.speedScale = voice.speedScale
  query.intonationScale = voice.intonationScale
  query.pitchScale = voice.pitchScale
  query.volumeScale = voice.volumeScale

  const response = await fetch(`${base}/synthesis?speaker=${speaker}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query)
  })
  if (!response.ok) {
    throw new Error(`読み上げの合成（synthesis）に失敗しました（HTTP ${response.status}）: ${text}`)
  }
  return Buffer.from(await response.arrayBuffer())
}

/** WAV のヘッダーを読んで長さ（秒）を出す。fmt と data のチャンクを探す */
export function wavDurationSeconds(wav: Buffer): number {
  if (
    wav.length < 12 ||
    wav.toString('ascii', 0, 4) !== 'RIFF' ||
    wav.toString('ascii', 8, 12) !== 'WAVE'
  ) {
    throw new Error('WAV ファイルではありません')
  }
  let byteRate = 0
  let offset = 12
  while (offset + 8 <= wav.length) {
    const id = wav.toString('ascii', offset, offset + 4)
    const size = wav.readUInt32LE(offset + 4)
    const body = offset + 8
    if (id === 'fmt ' && body + 12 <= wav.length) {
      byteRate = wav.readUInt32LE(body + 8)
    } else if (id === 'data') {
      if (byteRate <= 0) throw new Error('WAV の fmt チャンクがありません')
      // ストリーム出力などで size が実際より大きいときは、残りの長さに丸める
      const bytes = Math.min(size, wav.length - body)
      return bytes / byteRate
    }
    offset = body + size + (size % 2)
  }
  throw new Error('WAV に data チャンクがありません')
}

/**
 * 録画開始のずれの補正。
 * 画面の準備ができたら、左上にマゼンタの四角を出して時刻を記録し、消してから動画を始める。
 * 録画した WebM で四角が最初に写ったフレームの時刻との差が、録画開始のずれになる
 */
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/**
 * マーカーを出し、2 回の requestAnimationFrame のあとに解決する。
 * 解決値の時刻は page.clock で固定した日時が基準なので使わない（呼び出し側が Node の時刻を取る）
 */
export const MARKER_SHOW_SCRIPT = `new Promise((resolve) => {
  const el = document.createElement('div')
  el.setAttribute('data-guide-marker', '')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText =
    'position:fixed;left:0;top:0;width:24px;height:24px;background:#FF00FF;z-index:2147483647;pointer-events:none'
  document.body.appendChild(el)
  requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
})`

/** マーカーを消し、2 回の requestAnimationFrame を待つ（そのあとの画面には写らない）。時刻は返さない */
export const MARKER_HIDE_SCRIPT = `new Promise((resolve) => {
  document.querySelectorAll('[data-guide-marker]').forEach((el) => el.remove())
  requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))
})`

/** マーカーを出しておく時間（ミリ秒） */
export const MARKER_VISIBLE_MS = 200

/** 左上の小さな範囲（マーカーの内側）だけを調べる */
const CROP = 'crop=8:8:4:4'

export function buildMarkerDetectArgs(input: string): string[] {
  return [
    '-v',
    'error',
    '-i',
    input,
    '-vf',
    `${CROP},signalstats,metadata=print:file=-`,
    '-an',
    '-f',
    'null',
    '-'
  ]
}

/** マゼンタ（#FF00FF は YUV でおよそ U=212、V=234）とみなす U・V の下限 */
const MAGENTA_MIN = 190

/** signalstats の出力から、マゼンタが最初に写ったフレームの時刻（ミリ秒）を返す。なければ null */
export function parseMarkerFrames(output: string): number | null {
  for (const block of output.split(/^frame:/m).slice(1)) {
    const time = /pts_time:([0-9.eE+-]+)/.exec(block)
    const u = /signalstats\.UAVG=([0-9.]+)/.exec(block)
    const v = /signalstats\.VAVG=([0-9.]+)/.exec(block)
    if (time && u && v && Number(u[1]) >= MAGENTA_MIN && Number(v[1]) >= MAGENTA_MIN) {
      return Math.round(Number(time[1]) * 1000)
    }
  }
  return null
}

/** 切り出しの開始。見つからなければ（detectedMs が null）ずれ 0 */
export function startSecondsFor(input: {
  readyMs: number
  markMs: number
  detectedMs: number | null
}): { offsetMs: number; startSeconds: number } {
  const offsetMs = input.detectedMs === null ? 0 : input.detectedMs - input.markMs
  return {
    offsetMs,
    startSeconds: Math.max(0, input.readyMs + offsetMs) / 1000
  }
}

/** 録画した WebM から、マーカーが最初に写った時刻（ミリ秒）を調べる。見つからなければ null */
export async function detectMarker(webm: string): Promise<number | null> {
  const { stdout } = await execFileAsync('ffmpeg', buildMarkerDetectArgs(webm), {
    maxBuffer: 256 * 1024 * 1024
  })
  return parseMarkerFrames(stdout)
}

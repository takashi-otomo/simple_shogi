/** 読み上げの待ち時間と、読み上げが重ならないことの検査（純粋関数） */
import { NARRATION_GAP_SECONDS } from '../../src/guide/config'
import type { GuideVideo } from '../../src/guide/types'
import type { Manifest } from './video-manifest'
import { stepLabel } from './vtt'

/**
 * 手順の終わり（ミリ秒）。操作のあとの待ち時間と、読み上げが終わって少し間を置く時刻の遅いほう。
 * wait の操作は、待つ時間（actionDurationMs）が終わってから待ち時間を数える
 */
export function stepEndMs(input: {
  startMs: number
  actionMs: number
  pauseMs: number
  actionDurationMs?: number
  voiceDurationMs?: number
}): number {
  const afterAction = input.actionMs + (input.actionDurationMs ?? 0) + input.pauseMs
  if (input.voiceDurationMs === undefined) return afterAction
  return Math.max(afterAction, input.startMs + input.voiceDurationMs + NARRATION_GAP_SECONDS * 1000)
}

/**
 * 各読み上げが次の読み上げの開始までに終わり、最後の読み上げが動画の長さまでに終わることを調べる。
 * 問題があれば場所つきの文で返す（空なら合格）
 */
export function checkNarrationOverlap(
  video: GuideVideo,
  timeline: Manifest['timeline'],
  durationMs: number
): string[] {
  const problems: string[] = []
  const voices: { label: string; startMs: number; endMs: number }[] = []
  for (const [c, chapter] of video.chapters.entries()) {
    for (const [i, step] of chapter.steps.entries()) {
      if (!step.narration) continue
      const label = stepLabel(c, chapter.title, i)
      const voice = timeline.steps.find((s) => s.chapter === c && s.index === i)?.voice
      if (!voice) {
        problems.push(`${label}の読み上げがタイムラインにありません`)
        continue
      }
      voices.push({ label, startMs: voice.startMs, endMs: voice.startMs + voice.durationMs })
    }
  }
  for (const [n, voice] of voices.entries()) {
    const next = voices[n + 1]
    if (next && voice.endMs > next.startMs) {
      problems.push(
        `${voice.label}の読み上げが次の読み上げ（${next.label}）の開始までに終わりません` +
          `（終わり ${Math.round(voice.endMs)}ms、次の開始 ${Math.round(next.startMs)}ms）`
      )
    }
  }
  const last = voices.at(-1)
  if (last && last.endMs > durationMs) {
    problems.push(
      `${last.label}の読み上げが動画の長さまでに終わりません` +
        `（終わり ${Math.round(last.endMs)}ms、動画の長さ ${Math.round(durationMs)}ms）`
    )
  }
  return problems
}

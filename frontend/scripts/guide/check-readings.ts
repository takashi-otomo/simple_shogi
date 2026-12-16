/**
 * 駒の読みとマスの読みを、読み上げエンジンで確かめる（#70）。録画はしない。
 * 使い方: npm run guide:readings（VOICEVOX_URL のエンジンが要る。docker-compose --profile guide で実行する）
 * 1 つでも違えば終了コード 1。読みの辞書（src/guide/pronunciation.ts）を直してから、もう一度実行する
 */
import { GUIDE } from '../../src/guide/content'
import { applyPronunciation } from '../../src/guide/pronunciation'
import { PIECE_READINGS, readingFrames, readingProblem, squareFrames, termFrames } from './readings'
import { voicevoxUrl, waitForEngine } from './tts'

const url = voicevoxUrl()
await waitForEngine(url)
const speaker = String(GUIDE.voice.styleId)
const frames = [
  ...PIECE_READINGS.flatMap(([term, kana]) => readingFrames(term, kana)),
  ...squareFrames(),
  ...termFrames()
]
const problems: string[] = []
for (const frame of frames) {
  const text = applyPronunciation(frame.text)
  const response = await fetch(
    `${url.replace(/\/$/, '')}/audio_query?${new URLSearchParams({ text, speaker }).toString()}`,
    { method: 'POST' }
  )
  if (!response.ok) throw new Error(`読みの取得に失敗しました（HTTP ${response.status}）: ${text}`)
  const { kana } = (await response.json()) as { kana: string }
  const problem = readingProblem(frame, kana)
  if (problem) problems.push(problem)
}
console.log(`読み: ${frames.length - problems.length}/${frames.length} 件が期待どおり`)
for (const problem of problems) console.error(`  - ${problem}`)
if (problems.length > 0) process.exitCode = 1

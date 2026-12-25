/**
 * 撮る計画を立てる（撮影も録画もしない）。CI の Update Guide が、撮影の準備（ブラウザ・FFmpeg・ビルド）を
 * 省けるかを決めるのに使う。
 *
 * 使い方: npm run guide:plan [-- --github-output <ファイル>]
 *   画像は入力の指紋（fingerprint.ts）、動画は入力の指紋（video-manifest.ts）で、撮る数を数える。
 *   戦法の動画は定義だけで決め、画面の変更では数えない（#150）。
 *   動画の指紋には読み上げのエンジンの版が入るので、エンジン（VOICEVOX_URL）が動いている必要がある
 */
import { access, appendFile, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { GUIDE } from '../../src/guide/content'
import { allGuideVideos } from '../../src/guide/videos'
import { PRONUNCIATION } from '../../src/guide/pronunciation'
import { allGuideShots } from '../../src/guide/shots'
import { normalizeReport } from './annotation-report'
import { appFingerprint, planCapture, shotInputFingerprint } from './fingerprint'
import { videoKindOf } from './encode'
import { engineVersion, voicevoxUrl, waitForEngine } from './tts'
import {
  canSkipRecording,
  definitionHash,
  videoInputFingerprint,
  type Manifest
} from './video-manifest'

/** 撮る数から、準備が要るかと、表示用の 1 行と、GitHub Actions の出力を作る */
export function summarizePlan(counts: {
  images: number
  totalImages: number
  videos: number
  totalVideos: number
}): { needed: boolean; line: string; output: string } {
  const needed = counts.images > 0 || counts.videos > 0
  const line =
    `計画: 画像 ${counts.images}/${counts.totalImages} 枚・動画 ${counts.videos}/${counts.totalVideos} 本を撮る` +
    (needed ? '' : '（撮影の準備を省く）')
  return {
    needed,
    line,
    output: `needed=${needed}\nimages=${counts.images}\nvideos=${counts.videos}\n`
  }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false
  )
const readJson = async <T>(path: string, fallback: T): Promise<T> =>
  JSON.parse(await readFile(path, 'utf8').catch(() => JSON.stringify(fallback))) as T

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { 'github-output': { type: 'string' } } })
  const ROOT = fileURLToPath(new URL('../../', import.meta.url))
  const appHash = appFingerprint(ROOT, 'image')

  // 画像
  const shots = allGuideShots()
  const previousReport = normalizeReport(
    await readJson<unknown>(`${ROOT}scripts/guide/annotation-report.json`, {})
  )
  const images = new Set<string>()
  for (const shot of shots) {
    if (await exists(`${ROOT}public/guide/images/${shot.id}.png`)) images.add(shot.id)
  }
  const fingerprints = Object.fromEntries(
    shots.map((shot) => [shot.id, shotInputFingerprint(shot, appHash)])
  )
  const imagePlan = planCapture(shots, fingerprints, previousReport, images, false)

  // 動画
  const videos = allGuideVideos()
  const url = voicevoxUrl()
  await waitForEngine(url)
  const environment = {
    voice: GUIDE.voice,
    pronunciation: PRONUNCIATION,
    engineVersion: await engineVersion(url)
  }
  const videoAppHash = appFingerprint(ROOT, 'video')
  let videosToRecord = 0
  for (const video of videos) {
    const previous = await readJson<Manifest | null>(
      `${ROOT}scripts/guide/keyframes/${video.id}/manifest.json`,
      null
    )
    const nextDefinition = definitionHash(video, environment)
    const skip = canSkipRecording({
      kind: videoKindOf(video.id),
      previous,
      nextDefinition,
      nextInput: videoInputFingerprint(videoAppHash, nextDefinition),
      videoExists: await exists(`${ROOT}public/guide/videos/${video.id}.mp4`),
      all: false
    })
    if (!skip) videosToRecord += 1
  }

  const plan = summarizePlan({
    images: imagePlan.capture.length,
    totalImages: shots.length,
    videos: videosToRecord,
    totalVideos: videos.length
  })
  console.log(plan.line)
  if (values['github-output']) await appendFile(values['github-output'], plan.output)
}

// テストから読み込んだときは実行しない
if (import.meta.url.startsWith('file:') && process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}

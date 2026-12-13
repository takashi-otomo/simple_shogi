/**
 * 遊び方ガイドの操作動画を録画して MP4 にする。
 *
 * 使い方: npm run guide:video [-- --only <id>]
 * 接続先は環境変数 BASE_URL（既定 http://localhost:8080）。
 * 録画には FFmpeg が要る（docker-compose --profile guide で実行する）。
 *
 * 録画のたびに動画の見た目がわずかに揺れるため、操作ごとのキーフレーム（静止画）を
 * 前回と比べ、画面が変わったときだけ動画を作り直す。
 */
import { access, copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { GUIDE } from '../../src/guide/content'
import {
  GUIDE_VIDEO_SIZE,
  GUIDE_VIEWPORT,
  type GuideTarget,
  stepPauseSeconds,
  type GuideVideo
} from '../../src/guide/types'
import { countDifferentPixels } from './compare'
import { encodeVideo, checkVideoSpec, probeVideo } from './encode'
import {
  buildChaptersVtt,
  buildFfmetadata,
  buildSubtitlesVtt,
  buildTimelineJson,
  chapterTimes,
  stepLabel,
  type TimelineEntry
} from './vtt'
import { CURSOR_MOVE_MS, OVERLAY_SCRIPT } from './video-overlay'
import {
  decideUpdate,
  definitionHash,
  KEYFRAME_CHANNEL_TOLERANCE,
  RECORDER_VERSION,
  type Manifest
} from './video-manifest'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:8080'
const VIDEO_DIR = fileURLToPath(new URL('../../public/guide/videos/', import.meta.url))
const TIMELINE_PATH = fileURLToPath(new URL('../../src/guide/videoTimeline.json', import.meta.url))
const KEYFRAME_DIR = fileURLToPath(new URL('./keyframes/', import.meta.url))
/** 撮影ごとの差分を防ぐための固定時刻（capture.ts と同じ） */
const FIXED_TIME = new Date('2026-12-10T21:00:00+09:00')
const TIMEOUT_MS = 15_000
/** 録画の最初と最後に置く余白（ミリ秒） */
const MARGIN_MS = 800
/** カーソルが着いてからクリックまでの余裕（ミリ秒） */
const CLICK_DELAY_MS = 50

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false
  )

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function toLocator(page: Page, target: GuideTarget): Locator {
  return 'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })
}

const keyframeName = (index: number) => `${String(index + 1).padStart(2, '0')}.png`

interface Recording {
  webm: string
  readyMs: number
  keyframes: string[]
  chapters: { title: string; startMs: number }[]
  steps: { chapter: number; index: number; startMs: number; actionMs: number }[]
}

class StepError extends Error {}

async function record(browser: Browser, video: GuideVideo, tmp: string): Promise<Recording> {
  const t0 = Date.now()
  const context = await browser.newContext({
    viewport: { ...GUIDE_VIEWPORT },
    recordVideo: { dir: tmp, size: { ...GUIDE_VIDEO_SIZE } },
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo'
  })
  const result: Recording = { webm: '', readyMs: 0, keyframes: [], chapters: [], steps: [] }
  let page: Page | undefined
  try {
    context.setDefaultTimeout(TIMEOUT_MS)
    page = await context.newPage()
    await page.clock.setFixedTime(FIXED_TIME)
    await page.addInitScript(OVERLAY_SCRIPT)

    const url = new URL('/', BASE_URL)
    url.searchParams.set('scenario', video.scenario)
    const response = await page.goto(url.href)
    if (!response?.ok()) {
      throw new Error(`${url.href} を開けませんでした（HTTP ${response?.status() ?? '応答なし'}）`)
    }
    await page.getByRole('grid', { name: '将棋盤' }).waitFor({ state: 'visible' })
    result.readyMs = Date.now() - t0
    await sleep(MARGIN_MS)

    for (const [chapterIndex, chapter] of video.chapters.entries()) {
      result.chapters.push({ title: chapter.title, startMs: Date.now() - t0 })
      for (const [stepIndex, step] of chapter.steps.entries()) {
        const where = stepLabel(chapterIndex, chapter.title, stepIndex)
        const startMs = Date.now() - t0
        try {
          const { action } = step
          if (action.type === 'click') {
            const locator = toLocator(page, action.target)
            await locator.scrollIntoViewIfNeeded()
            const box = await locator.boundingBox()
            if (!box) throw new Error('対象の位置が分かりません')
            const x = Math.round(box.x + box.width / 2)
            const y = Math.round(box.y + box.height / 2)
            await page.evaluate(`window.__guideMoveCursor(${x}, ${y})`)
            await sleep(CURSOR_MOVE_MS + CLICK_DELAY_MS)
            result.steps.push({
              chapter: chapterIndex,
              index: stepIndex,
              startMs,
              actionMs: Date.now() - t0
            })
            await page.evaluate(`window.__guideRipple(${x}, ${y})`)
            await locator.click()
          } else if (action.type === 'press') {
            result.steps.push({
              chapter: chapterIndex,
              index: stepIndex,
              startMs,
              actionMs: Date.now() - t0
            })
            await page.keyboard.press(action.key)
          } else {
            result.steps.push({
              chapter: chapterIndex,
              index: stepIndex,
              startMs,
              actionMs: Date.now() - t0
            })
            await sleep(action.seconds * 1000)
          }
          await sleep(stepPauseSeconds(step) * 1000)
          const path = join(tmp, `keyframe-${keyframeName(result.keyframes.length)}`)
          await page.screenshot({ path })
          result.keyframes.push(path)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new StepError(`${where}で失敗しました: ${message}`)
        }
      }
    }
    await sleep(MARGIN_MS)
  } finally {
    await context.close()
  }
  const path = await page?.video()?.path()
  if (!path) throw new Error('録画ファイルができませんでした')
  result.webm = path
  return result
}

async function readManifest(path: string): Promise<Manifest | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as Manifest
  } catch {
    return null
  }
}

/** 動画を処理し、その時点のマニフェスト（keep なら前回のもの）を返す */
async function processVideo(browser: Browser, video: GuideVideo): Promise<Manifest> {
  const tmp = await mkdtemp(join(tmpdir(), `guide-video-${video.id}-`))
  try {
    const recording = await record(browser, video, tmp)

    const keyframeDir = join(KEYFRAME_DIR, video.id)
    const manifestPath = join(keyframeDir, 'manifest.json')
    const mp4Path = join(VIDEO_DIR, `${video.id}.mp4`)
    const previous = await readManifest(manifestPath)
    const nextHash = definitionHash(video)

    let keyframeDiffs: number[] | null = null
    if (previous !== null && previous.keyframes === recording.keyframes.length) {
      const olds = recording.keyframes.map((_, i) => join(keyframeDir, keyframeName(i)))
      if ((await Promise.all(olds.map(exists))).every(Boolean)) {
        keyframeDiffs = await Promise.all(
          recording.keyframes.map((fresh, i) =>
            countDifferentPixels(browser, olds[i], fresh, KEYFRAME_CHANNEL_TOLERANCE)
          )
        )
      }
    }

    const decision = decideUpdate({
      previous,
      nextHash,
      keyframeDiffs,
      videoExists: await exists(mp4Path)
    })
    if (decision.action === 'keep') {
      console.log(`同じ ${video.id}`)
      if (previous === null) throw new Error(`${video.id} のマニフェストがありません`)
      return previous
    }

    const { readyMs } = recording
    const timeline: Manifest['timeline'] = {
      chapters: recording.chapters.map((c) => ({ title: c.title, startMs: c.startMs - readyMs })),
      steps: recording.steps.map((s) => ({
        ...s,
        startMs: s.startMs - readyMs,
        actionMs: s.actionMs - readyMs
      }))
    }

    // チャプターの終わりに動画の長さが要るため、まずチャプターなしで変換して長さを測り、
    // そのあとチャプター付きで変換し直す
    const draft = join(tmp, `${video.id}-draft.mp4`)
    await encodeVideo({
      input: recording.webm,
      output: draft,
      startSeconds: readyMs / 1000
    })
    const durationSeconds = (await probeVideo(draft)).durationSeconds
    const metadataPath = join(tmp, `${video.id}.ffmetadata`)
    await writeFile(metadataPath, buildFfmetadata(video, timeline, durationSeconds))
    const encoded = join(tmp, `${video.id}.mp4`)
    await encodeVideo({
      input: recording.webm,
      output: encoded,
      startSeconds: readyMs / 1000,
      metadata: metadataPath
    })
    const probe = await probeVideo(encoded)
    const problems = checkVideoSpec(probe, { chapters: video.chapters.length })
    if (problems.length > 0) {
      throw new Error(`動画 ${video.id} が基準を満たしません: ${problems.join(' / ')}`)
    }

    await mkdir(VIDEO_DIR, { recursive: true })
    await copyFile(encoded, mp4Path)
    // 古いキーフレームの余りを残さない
    await rm(keyframeDir, { recursive: true, force: true })
    await mkdir(keyframeDir, { recursive: true })
    for (const [i, path] of recording.keyframes.entries()) {
      await copyFile(path, join(keyframeDir, keyframeName(i)))
    }
    const manifest: Manifest = {
      version: RECORDER_VERSION,
      definitionHash: nextHash,
      keyframes: recording.keyframes.length,
      durationSeconds: Math.round(probe.durationSeconds * 1000) / 1000,
      timeline
    }
    await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)

    // 字幕とチャプターの WebVTT（長さは変換後の動画に合わせる）
    const subtitlesPath = join(VIDEO_DIR, `${video.id}.ja.vtt`)
    const hasNarration = video.chapters.some((c) => c.steps.some((st) => st.narration))
    if (hasNarration) {
      await writeFile(subtitlesPath, buildSubtitlesVtt(video, timeline, probe.durationSeconds))
    } else {
      await rm(subtitlesPath, { force: true })
    }
    await writeFile(
      join(VIDEO_DIR, `${video.id}.chapters.vtt`),
      buildChaptersVtt(video, timeline, probe.durationSeconds)
    )
    console.log(`更新 ${video.id}（${decision.reason}）`)
    return manifest
  } finally {
    await rm(tmp, { recursive: true, force: true })
  }
}

async function writeTimelineJson(
  all: GuideVideo[],
  processed: Map<string, Manifest>
): Promise<void> {
  const entries: TimelineEntry[] = []
  for (const video of all) {
    const manifest =
      processed.get(video.id) ?? (await readManifest(join(KEYFRAME_DIR, video.id, 'manifest.json')))
    if (!manifest)
      throw new Error(`${video.id} のマニフェストがありません。--only なしで録画してください`)
    entries.push({
      id: video.id,
      durationSeconds: manifest.durationSeconds,
      chapters: chapterTimes(video, manifest.timeline, manifest.durationSeconds).map((c) => ({
        title: c.title,
        start: c.start
      }))
    })
  }
  const next = buildTimelineJson(entries)
  const current = await readFile(TIMELINE_PATH, 'utf8').catch(() => null)
  if (current !== next) {
    await writeFile(TIMELINE_PATH, next)
    console.log(`更新 ${TIMELINE_PATH}`)
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' } } })

  const all = GUIDE.sections.flatMap((section) => (section.video ? [section.video] : []))
  const videos = all.filter((video) => values.only === undefined || video.id === values.only)
  if (videos.length === 0) {
    throw new Error(
      values.only === undefined
        ? '録画対象の動画がありません'
        : `--only で指定した id がありません: ${values.only}`
    )
  }

  const failed: string[] = []
  const manifests = new Map<string, Manifest>()
  const browser = await chromium.launch()
  try {
    for (const video of videos) {
      try {
        manifests.set(video.id, await processVideo(browser, video))
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        failed.push(`${video.id}: ${message}`)
        console.error(`失敗 ${video.id}: ${message}`)
      }
    }
  } finally {
    await browser.close()
  }

  // 全動画の長さとチャプターの時刻を、アプリが読む JSON に書き出す（--only のときは他の動画も既存のマニフェストから）
  if (failed.length === 0) await writeTimelineJson(all, manifests)

  console.log(`動画: ${videos.length - failed.length}/${videos.length} 本（出力先 ${VIDEO_DIR}）`)
  if (failed.length > 0) {
    console.error(`録画に失敗した動画:\n${failed.map((f) => `  - ${f}`).join('\n')}`)
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

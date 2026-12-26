/**
 * 遊び方ガイドの操作動画を録画して MP4 にする。
 *
 * 使い方: npm run guide:video [-- --only <id> | --all] [-- --kind operation|tactic] [-- --concurrency <本数>]
 *   既定では、入力の指紋（画面の指紋 ＋ 動画の定義）が前回と同じで動画もあれば録画しない。--all で全部録画する
 *   失敗が続くと中止してアラートを出す（recording-guard.ts）。3 回失敗した動画は --reset-failures を付けるまで録画しない
 *   戦法の動画（tactic）は、画面が変わっても定義が同じなら録画しない（#150）。まとめて録り直すのは --all --kind tactic
 *         npm run guide:audio [-- --only <id>]（= --audio-only。録画せず、読み上げと合成だけやり直す）
 * --audio-only は、操作・間・テロップ（structureHash）が変わっておらず、新しい読み上げが各手順に収まるときだけできる。
 * できないときは何も書き換えず、録画からやり直す案内を出して終了コード 1 にする。
 * 接続先は環境変数 BASE_URL（既定 http://localhost:8080）。
 * 録画には FFmpeg と VOICEVOX エンジンが要る（docker-compose --profile guide で実行する）。
 * エンジンの URL は環境変数 VOICEVOX_URL（既定 http://127.0.0.1:50021）。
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
import { allGuideVideos } from '../../src/guide/videos'
import { applyPronunciation, PRONUNCIATION } from '../../src/guide/pronunciation'
import { GUIDE_CAMERA_MOVE_SECONDS, GUIDE_VIDEO_SIZE, GUIDE_VIEWPORT } from '../../src/guide/config'
import type { GuideTarget, GuideVideo } from '../../src/guide/types'
import { stepPauseSeconds, stepSfx } from '../../src/guide/steps'
import {
  detectMarker,
  MARKER_HIDE_SCRIPT,
  MARKER_SHOW_SCRIPT,
  MARKER_VISIBLE_MS,
  startSecondsFor
} from './calibration'
import { runAudioOnly } from './audio-only'
import { type CameraTelop, checkCameraFraming, defaultZoom, type TimelineCamera } from './camera'
import { countDifferentPixels } from './compare'
import { mapWithConcurrency, resolveConcurrency } from './concurrency'
import { appFingerprint, screenFingerprint } from './fingerprint'
import { createRecordingGuard, formatAlert, maxConcurrency } from './recording-guard'
import {
  buildMixInputs,
  checkVideoSpec,
  videoKindOf,
  encodeVideo,
  measureLoudness,
  mixAndNormalize,
  probeVideo,
  retryCrf
} from './encode'
import { checkNarrationOverlap, stepEndMs } from './narration'
import {
  captionIntervals,
  captionPlacement,
  captionWidth,
  captionBottom,
  renderCaptionPng,
  type CaptionBoard
} from './caption'
import {
  type Rect,
  renderTelopPng,
  TELOP_SHADOW_PAD_PX,
  telopIntervals,
  telopPlacement
} from './telop'
import { createSfx, SFX_KINDS, type SfxKind } from './sfx'
import { engineVersion, synthesize, voicevoxUrl, waitForEngine, wavDurationSeconds } from './tts'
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
  canSkipRecording,
  decideUpdate,
  definitionHash,
  videoInputFingerprint,
  KEYFRAME_CHANNEL_TOLERANCE,
  RECORDER_VERSION,
  isKeyframeStep,
  keyframeCount,
  structureHash,
  type HashEnvironment,
  type Manifest,
  type TimelineStep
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

type Box = { x: number; y: number; width: number; height: number }

/** 対象に当てはまるすべての要素の範囲（画面の座標） */
const elementRects = (locator: Locator): Promise<Box[]> =>
  locator.evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    })
  )

/** 対象に当てはまるすべての要素を囲む範囲（画面の座標）。1 つも無ければ null */
async function unionBox(locator: Locator): Promise<Box | null> {
  const rects = await elementRects(locator)
  if (rects.length === 0) return null
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  const right = Math.max(...rects.map((r) => r.x + r.width))
  const bottom = Math.max(...rects.map((r) => r.y + r.height))
  return { x, y, width: right - x, height: bottom - y }
}

function toLocator(page: Page, target: GuideTarget): Locator {
  return 'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })
}

const keyframeName = (index: number) => `${String(index + 1).padStart(2, '0')}.png`

/** 合成した読み上げ（WAV のパスと長さ）。キーは narrationKey */
type Narrations = Map<string, { path: string; durationMs: number }>

const narrationKey = (chapter: number, index: number) => `${chapter}:${index}`

interface Recording {
  webm: string
  /** 録画の準備ができた時刻（マーカーを消したあと） */
  readyMs: number
  /** マーカーを出した時刻（録画の開始のずれを測る基準） */
  markMs: number
  keyframes: string[]
  chapters: { title: string; startMs: number }[]
  steps: TimelineStep[]
  /** 盤（.board）の矩形のうち、字幕の配置に使う値（動画の座標）。録画の最初の画面で測る */
  board?: CaptionBoard
  /** ヘッダー中央の手番の表示（.turn-indicator）の矩形（動画の座標）。top-left のテロップがあるときだけ測る */
  turnIndicator?: Rect
}

class StepError extends Error {}

/** 動画の台本をすべて合成して WAV にし、長さを測る（録画の待ち時間を決めるため、録画の前に行う） */
async function synthesizeNarrations(
  video: GuideVideo,
  url: string,
  dir: string
): Promise<Narrations> {
  const result: Narrations = new Map()
  for (const [c, chapter] of video.chapters.entries()) {
    for (const [i, step] of chapter.steps.entries()) {
      if (!step.narration) continue
      const wav = await synthesize(url, applyPronunciation(step.narration), GUIDE.voice)
      const path = join(dir, `voice-${c}-${i}.wav`)
      await writeFile(path, wav)
      result.set(narrationKey(c, i), { path, durationMs: wavDurationSeconds(wav) * 1000 })
    }
  }
  return result
}

async function record(
  browser: Browser,
  video: GuideVideo,
  tmp: string,
  narrations: Narrations
): Promise<Recording> {
  const t0 = Date.now()
  const context = await browser.newContext({
    viewport: { ...GUIDE_VIEWPORT },
    recordVideo: { dir: tmp, size: { ...GUIDE_VIDEO_SIZE } },
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo'
  })
  const result: Recording = {
    webm: '',
    readyMs: 0,
    markMs: 0,
    keyframes: [],
    chapters: [],
    steps: []
  }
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
    // 録画開始のずれを測るため、マゼンタの四角を出して時刻を記録し、消してから動画を始める
    // 時刻は Node 側で取る。ページ内の Date と performance は page.clock で固定した日時を基準に
    // 動くため、実際の時刻と比べられない（2026-12-13 に約 65.8 時間ずれた）
    await page.evaluate(MARKER_SHOW_SCRIPT)
    result.markMs = Date.now() - t0
    await sleep(MARKER_VISIBLE_MS)
    await page.evaluate(MARKER_HIDE_SCRIPT)
    result.readyMs = Date.now() - t0
    await sleep(MARGIN_MS)

    // 最初の画面（最初の手順の前）もキーフレームにする。開始ダイアログのように、最初の手順で閉じる画面の変化を検出するため
    const initialKeyframe = join(tmp, `keyframe-${keyframeName(result.keyframes.length)}`)
    await page.screenshot({ path: initialKeyframe })
    result.keyframes.push(initialKeyframe)

    // 字幕（盤の上に重ねる）の位置と、左上のテロップの避ける場所を、録画中に測る（ビューポートを動画の大きさに縮める比で直す）
    const scale = GUIDE_VIDEO_SIZE.width / GUIDE_VIEWPORT.width
    const needsBoard = video.chapters.some((c) =>
      c.steps.some((st) => st.narration || st.camera || st.telop?.position === 'middle')
    )
    if (needsBoard) {
      const boardBox = await page.locator('.board').first().boundingBox()
      if (!boardBox) throw new Error(`動画 ${video.id}: 盤（.board）の位置を測れません`)
      result.board = {
        x: boardBox.x * scale,
        width: boardBox.width * scale,
        top: boardBox.y * scale
      }
    }
    const needsIndicator = video.chapters.some((c) =>
      c.steps.some((st) => st.telop && (st.telop.position ?? 'top-left') === 'top-left')
    )
    if (needsIndicator) {
      const box = await page.locator('.turn-indicator').first().boundingBox()
      if (!box) throw new Error(`動画 ${video.id}: 手番の表示（.turn-indicator）の位置を測れません`)
      result.turnIndicator = {
        x: box.x * scale,
        y: box.y * scale,
        width: box.width * scale,
        height: box.height * scale
      }
    }

    /** いま出ている赤枠の指定 */
    let shownMarks: string | undefined
    for (const [chapterIndex, chapter] of video.chapters.entries()) {
      result.chapters.push({ title: chapter.title, startMs: Date.now() - t0 })
      for (const [stepIndex, step] of chapter.steps.entries()) {
        const where = stepLabel(chapterIndex, chapter.title, stepIndex)
        const startMs = Date.now() - t0
        try {
          const { action } = step
          // カメラの動きを記録する（対象の位置は、スクロールせずに今の画面で測る）
          let camera: TimelineCamera | undefined
          // 赤枠は、前の手順と同じ指定なら残し、違えばカメラが動く前に消す
          const marks = JSON.stringify(step.marks)
          const newMarks = marks !== shownMarks
          if (newMarks && shownMarks !== undefined) await page.evaluate('window.__guideHideMarks()')
          shownMarks = marks
          if (step.camera === 'reset') {
            camera = { startMs, zoom: 1 }
          } else if (step.camera) {
            const box = await unionBox(toLocator(page, step.camera.target))
            if (!box) throw new Error('カメラの対象の位置が分かりません')
            const scale = GUIDE_VIDEO_SIZE.width / GUIDE_VIEWPORT.width
            const target = {
              x: box.x * scale,
              y: box.y * scale,
              width: box.width * scale,
              height: box.height * scale
            }
            // 盤の上端も記録する（寄った対象を、盤のすぐ上に重ねる字幕の下に映すため）
            const board = await page.locator('.board').first().boundingBox()
            const boardTop = board ? board.y * scale : undefined
            camera = {
              startMs,
              target,
              zoom: step.camera.zoom ?? defaultZoom(target),
              ...(boardTop !== undefined && { boardTop })
            }
          }
          let cursorMs: number | undefined

          const voice = narrations.get(narrationKey(chapterIndex, stepIndex))
          const sfx = stepSfx(step)
          /** 操作の瞬間を記録する（読み上げは手順の開始から、効果音は操作の瞬間に鳴らす） */
          const markAction = (): number => {
            const actionMs = Date.now() - t0
            const entry: TimelineStep = {
              chapter: chapterIndex,
              index: stepIndex,
              startMs,
              actionMs
            }
            if (voice) entry.voice = { startMs, durationMs: Math.round(voice.durationMs) }
            if (sfx !== 'none') {
              entry.sfx = sfx
              entry.sfxMs = actionMs
            }
            if (camera) entry.camera = camera
            if (cursorMs !== undefined) entry.cursorMs = cursorMs
            result.steps.push(entry)
            return actionMs
          }
          // カメラが動くあいだは、カーソルを動かさずに待つ
          if (camera) await sleep(GUIDE_CAMERA_MOVE_SECONDS * 1000)
          if (step.marks && newMarks) {
            const boxes = await elementRects(toLocator(page, step.marks))
            if (boxes.length === 0) throw new Error('赤枠の対象が見つかりません')
            await page.evaluate(`window.__guideShowMarks(${JSON.stringify(boxes)})`)
          }
          let actionMs: number
          let actionDurationMs = 0
          if (action.type === 'click') {
            const locator = toLocator(page, action.target)
            await locator.scrollIntoViewIfNeeded()
            const box = await locator.boundingBox()
            if (!box) throw new Error('対象の位置が分かりません')
            const x = Math.round(box.x + box.width / 2)
            const y = Math.round(box.y + box.height / 2)
            if (camera) cursorMs = Date.now() - t0
            await page.evaluate(`window.__guideMoveCursor(${x}, ${y})`)
            await sleep(CURSOR_MOVE_MS + CLICK_DELAY_MS)
            actionMs = markAction()
            await page.evaluate(`window.__guideRipple(${x}, ${y})`)
            await locator.click()
          } else if (action.type === 'press') {
            actionMs = markAction()
            await page.keyboard.press(action.key)
          } else {
            actionMs = markAction()
            actionDurationMs = action.seconds * 1000
            await sleep(actionDurationMs)
          }
          // 操作のあとの待ち時間と、読み上げが終わって少し間を置く時刻の遅いほうまで待つ
          const endMs = stepEndMs({
            startMs,
            actionMs,
            actionDurationMs,
            pauseMs: stepPauseSeconds(step) * 1000,
            voiceDurationMs: voice?.durationMs
          })
          await sleep(endMs - (Date.now() - t0))
          if (isKeyframeStep(video, chapterIndex, stepIndex)) {
            const path = join(tmp, `keyframe-${keyframeName(result.keyframes.length)}`)
            await page.screenshot({ path })
            result.keyframes.push(path)
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new StepError(`${where}で失敗しました: ${message}`)
        }
      }
    }
    await sleep(MARGIN_MS)
    if (result.keyframes.length !== keyframeCount(video)) {
      throw new Error(
        `キーフレームの枚数が合いません（${result.keyframes.length} 枚、想定は ${keyframeCount(video)} 枚）`
      )
    }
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
async function processVideo(
  browser: Browser,
  video: GuideVideo,
  environment: HashEnvironment,
  voiceUrl: string,
  appHash: string,
  checkScreen: () => void
): Promise<Manifest> {
  const tmp = await mkdtemp(join(tmpdir(), `guide-video-${video.id}-`))
  try {
    const narrations = await synthesizeNarrations(video, voiceUrl, tmp)
    const recording = await record(browser, video, tmp, narrations)
    checkScreen()

    const keyframeDir = join(KEYFRAME_DIR, video.id)
    const manifestPath = join(keyframeDir, 'manifest.json')
    const mp4Path = join(VIDEO_DIR, `${video.id}.mp4`)
    const previous = await readManifest(manifestPath)
    const nextHash = definitionHash(video, environment)
    const inputFingerprint = videoInputFingerprint(appHash, nextHash)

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
      if (previous.structureHash === undefined || previous.inputFingerprint !== inputFingerprint) {
        // 構造のハッシュ（一度だけの移行）と入力の指紋を書き足す（中身が同じなら書き換えない）
        const migrated: Manifest = {
          ...previous,
          structureHash: previous.structureHash ?? structureHash(video),
          inputFingerprint
        }
        await writeFile(manifestPath, `${JSON.stringify(migrated, null, 2)}\n`)
        console.log(`入力の指紋を記録 ${video.id}`)
        return migrated
      }
      return previous
    }

    // 録画した WebM でマーカーが最初に写った時刻から、録画開始のずれを求める
    const { readyMs } = recording
    const detectedMs = await detectMarker(recording.webm)
    if (detectedMs === null) {
      throw new Error(
        '録画にマーカーが写っていないため、映像と音声・字幕のずれを直せません。負荷を下げて録画し直してください'
      )
    }
    const { offsetMs, startSeconds } = startSecondsFor({
      readyMs,
      markMs: recording.markMs,
      detectedMs
    })
    console.log(`録画開始のずれ ${video.id}: ${offsetMs}ms`)

    const timeline: Manifest['timeline'] = {
      chapters: recording.chapters.map((c) => ({ title: c.title, startMs: c.startMs - readyMs })),
      steps: recording.steps.map((s) => ({
        ...s,
        startMs: s.startMs - readyMs,
        actionMs: s.actionMs - readyMs,
        ...(s.voice && { voice: { ...s.voice, startMs: s.voice.startMs - readyMs } }),
        ...(s.sfxMs !== undefined && { sfxMs: s.sfxMs - readyMs }),
        ...(s.camera && { camera: { ...s.camera, startMs: s.camera.startMs - readyMs } }),
        ...(s.cursorMs !== undefined && { cursorMs: s.cursorMs - readyMs })
      }))
    }

    // チャプターの終わりに動画の長さが要るため、まず音声なし・チャプターなしで変換して長さを測り、
    // そのあと音声とチャプター付きで変換し直す
    const draft = join(tmp, `${video.id}-draft.mp4`)
    await encodeVideo({ input: recording.webm, output: draft, startSeconds })
    const durationSeconds = (await probeVideo(draft)).durationSeconds

    const overlaps = checkNarrationOverlap(video, timeline, durationSeconds * 1000)
    if (overlaps.length > 0) {
      throw new Error(`読み上げが重なっています: ${overlaps.join(' / ')}`)
    }

    // 読み上げと効果音を混ぜ、2 パスの loudnorm で -16 LUFS にそろえる
    const sfxPaths = {} as Record<SfxKind, string>
    for (const kind of SFX_KINDS) {
      sfxPaths[kind] = join(tmp, `sfx-${kind}.wav`)
      await createSfx(kind, sfxPaths[kind])
    }
    const mixInputs = buildMixInputs(timeline.steps, {
      voicePath: (c, i) => narrations.get(narrationKey(c, i))?.path ?? '',
      sfxPaths,
      sfxVolume: GUIDE.voice.sfxVolume
    })
    if (mixInputs.length === 0) throw new Error(`動画 ${video.id} に読み上げも効果音もありません`)
    const audioPath = join(tmp, `${video.id}-audio.wav`)
    await mixAndNormalize({
      inputs: mixInputs,
      durationSeconds,
      mixPath: join(tmp, `${video.id}-mix.wav`),
      output: audioPath
    })

    const metadataPath = join(tmp, `${video.id}.ffmetadata`)
    await writeFile(metadataPath, buildFfmetadata(video, timeline, durationSeconds))
    // テロップは、録画に使ったブラウザで PNG に描いて重ねる（下書きには付けない）
    const telops = []
    const cameraTelops: CameraTelop[] = []
    for (const [n, interval] of telopIntervals(video, timeline.steps, durationSeconds).entries()) {
      const image = await renderTelopPng(browser, interval.text)
      const path = join(tmp, `${video.id}-telop-${n}.png`)
      await writeFile(path, image.png)
      const placement = telopPlacement(interval.position, image, {
        captionBottom: recording.board && captionBottom(recording.board.top),
        turnIndicator: recording.turnIndicator,
        text: interval.text
      })
      telops.push({
        path,
        ...placement,
        startSeconds: interval.startSeconds,
        endSeconds: interval.endSeconds
      })
      // 影の余白を除いた本体の矩形（カメラの検査に使う）
      cameraTelops.push({
        rect: {
          x: placement.x + TELOP_SHADOW_PAD_PX,
          y: placement.y + TELOP_SHADOW_PAD_PX,
          width: image.width - TELOP_SHADOW_PAD_PX * 2,
          height: image.height - TELOP_SHADOW_PAD_PX * 2
        },
        startSeconds: interval.startSeconds,
        endSeconds: interval.endSeconds
      })
    }
    // 字幕は、盤の上（後手の帯と状態の行の上）に、盤より少し広い幅で焼き込む（VTT と同じタイムラインから）
    const captions = []
    const captionIntervalList = captionIntervals(video, timeline, durationSeconds)
    if (captionIntervalList.length > 0 && !recording.board) {
      throw new Error(`動画 ${video.id}: 盤の位置を測れていないため、字幕を置けません`)
    }
    for (const [n, interval] of captionIntervalList.entries()) {
      const board = recording.board as CaptionBoard
      const image = await renderCaptionPng(browser, interval.text, captionWidth(board))
      const path = join(tmp, `${video.id}-caption-${n}.png`)
      await writeFile(path, image.png)
      const placement = captionPlacement(image, board, interval.text)
      // 左上のテロップと同じ時間に出るなら、矩形が重ならないことを確かめる
      const captionRect = {
        x: placement.x,
        y: placement.y,
        width: image.width,
        height: image.height
      }
      for (const telop of cameraTelops) {
        const sameTime =
          telop.startSeconds < interval.endSeconds && interval.startSeconds < telop.endSeconds
        const r = telop.rect
        const overlap =
          r.x < captionRect.x + captionRect.width &&
          captionRect.x < r.x + r.width &&
          r.y < captionRect.y + captionRect.height &&
          captionRect.y < r.y + r.height
        if (sameTime && overlap) {
          throw new Error(
            `動画 ${video.id}: 字幕「${interval.text}」が、同じ時間に出るテロップと重なります。文を短くしてください`
          )
        }
      }
      captions.push({
        path,
        ...placement,
        startSeconds: interval.startSeconds,
        endSeconds: interval.endSeconds
      })
    }
    // カメラの動きを時刻順に集め、画面の外に出ないか・テロップと重ならないかを調べる
    const cameras = timeline.steps
      .flatMap((s) => (s.camera ? [s.camera] : []))
      .sort((a, b) => a.startMs - b.startMs)
    if (cameras.length > 0) {
      const framing = checkCameraFraming(cameras, {
        durationSeconds,
        telops: cameraTelops,
        captionBottom: recording.board && captionBottom(recording.board.top)
      })
      if (framing.length > 0) {
        throw new Error(`動画 ${video.id} のカメラの動きに問題があります: ${framing.join(' / ')}`)
      }
    }
    const encoded = join(tmp, `${video.id}.mp4`)
    const encodeArgs = {
      input: recording.webm,
      output: encoded,
      startSeconds,
      audio: audioPath,
      metadata: metadataPath,
      ...(captions.length > 0 && { captions }),
      ...(telops.length > 0 && { telops }),
      ...(cameras.length > 0 && { cameras })
    }
    await encodeVideo(encodeArgs)
    let probe = await probeVideo(encoded)
    const crf = retryCrf(videoKindOf(video.id), probe.sizeBytes)
    if (crf !== null) {
      console.log(`容量の上限を超えたので、CRF ${crf} で変換し直します ${video.id}`)
      await encodeVideo({ ...encodeArgs, crf })
      probe = await probeVideo(encoded)
    }
    probe.loudnessLufs = await measureLoudness(encoded)
    const problems = checkVideoSpec(probe, {
      chapters: video.chapters.length,
      kind: videoKindOf(video.id)
    })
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
      structureHash: structureHash(video),
      inputFingerprint,
      keyframes: recording.keyframes.length,
      durationSeconds: Math.round(probe.durationSeconds * 1000) / 1000,
      offsetMs,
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
  let values: {
    only?: string
    all?: boolean
    kind?: string
    'audio-only'?: boolean
    concurrency?: string
    'reset-failures'?: boolean
  }
  try {
    values = parseArgs({
      options: {
        only: { type: 'string' },
        all: { type: 'boolean' },
        kind: { type: 'string' },
        'audio-only': { type: 'boolean' },
        concurrency: { type: 'string' },
        'reset-failures': { type: 'boolean' }
      }
    }).values
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(
      `${message}\n使い方: npm run guide:video [-- --only <id> | --all] [-- --kind operation|tactic] / npm run guide:audio [-- --only <id>]（--audio-only は録画せず読み上げと合成だけやり直す）`,
      { cause: error }
    )
  }

  const all = allGuideVideos()
  if (values.kind !== undefined && values.kind !== 'operation' && values.kind !== 'tactic') {
    throw new Error(`--kind は operation か tactic で指定してください: ${values.kind}`)
  }
  const videos = all.filter(
    (video) =>
      (values.only === undefined || video.id === values.only) &&
      (values.kind === undefined || videoKindOf(video.id) === values.kind)
  )
  if (videos.length === 0) {
    throw new Error(
      values.only === undefined
        ? '録画対象の動画がありません'
        : `--only で指定した id がありません: ${values.only}`
    )
  }

  // 読み上げの合成に使うエンジンを待ち、その版を定義のハッシュに入れる
  const voiceUrl = voicevoxUrl()
  await waitForEngine(voiceUrl)
  const environment: HashEnvironment = {
    voice: GUIDE.voice,
    pronunciation: PRONUNCIATION,
    engineVersion: await engineVersion(voiceUrl)
  }
  console.log(`VOICEVOX エンジン ${environment.engineVersion}（${voiceUrl}）`)

  if (values['audio-only']) {
    // 録画もブラウザも使わない。やり直せなければ例外（何も書き換えない）
    const manifests = await runAudioOnly(videos, environment, voiceUrl, {
      videoDir: VIDEO_DIR,
      keyframeDir: KEYFRAME_DIR
    })
    await writeTimelineJson(all, manifests)
    console.log(
      `読み上げを作り直した動画: ${manifests.size}/${videos.length} 本（出力先 ${VIDEO_DIR}）`
    )
    console.log(
      '注意: 映像は録画し直していません。画面（文言・配置・操作）を変えたときは guide:video で録画してください（CI の録画では、画面の変化をキーフレームで検出して作り直します）'
    )
    return
  }

  // 同時に録画する本数。録画は実時間で進むので、CPU が混むとこま落ちや長さの揺れが出る。
  // そのため既定は 1 本ずつにし、負荷を測ったうえで引数か環境変数で増やす
  const concurrency = resolveConcurrency({
    cli: values.concurrency,
    env: process.env.GUIDE_VIDEO_CONCURRENCY,
    envName: 'GUIDE_VIDEO_CONCURRENCY',
    fallback: 1
  })
  const ci = process.env.GITHUB_ACTIONS === 'true'
  if (concurrency > maxConcurrency(ci)) {
    throw new Error(
      `同時に録画できるのは ${maxConcurrency(ci)} 本までです（指定は ${concurrency} 本）。CPU が混むと、こま落ちや時刻のずれが出ます`
    )
  }
  const root = fileURLToPath(new URL('../../', import.meta.url))
  const guard = createRecordingGuard({
    historyPath: join(root, 'scripts/guide/.recording-failures.json'),
    screenHash: () => screenFingerprint(root)
  })
  if (values['reset-failures']) guard.reset(videos.map((video) => video.id))
  const failed: string[] = []
  const manifests = new Map<string, Manifest>()
  // 入力の指紋が前回と同じで動画もあるものは、録画せずに前回のまま残す（--only と --all は必ず録画する）
  const appHash = appFingerprint(root, 'video')
  const toRecord: GuideVideo[] = []
  for (const video of videos) {
    const previous = await readManifest(join(KEYFRAME_DIR, video.id, 'manifest.json'))
    const nextDefinition = definitionHash(video, environment)
    const skip = canSkipRecording({
      kind: videoKindOf(video.id),
      previous,
      nextDefinition,
      nextInput: videoInputFingerprint(appHash, nextDefinition),
      videoExists: await exists(join(VIDEO_DIR, `${video.id}.mp4`)),
      all: values.all === true || values.only !== undefined
    })
    if (skip && previous) {
      manifests.set(video.id, previous)
      console.log(`同じ ${video.id}（入力が同じなので録画しません）`)
    } else {
      toRecord.push(video)
    }
  }
  const browser = toRecord.length > 0 ? await chromium.launch() : null
  try {
    const settled = browser
      ? await mapWithConcurrency(toRecord, concurrency, (video) =>
          guard.run(video.id, (checkScreen) =>
            processVideo(browser, video, environment, voiceUrl, appHash, checkScreen)
          )
        )
      : []
    for (const [i, outcome] of settled.entries()) {
      const video = toRecord[i]
      if (outcome.ok) {
        manifests.set(video.id, outcome.value)
      } else {
        const message =
          outcome.error instanceof Error ? outcome.error.message : String(outcome.error)
        failed.push(`${video.id}: ${message}`)
        console.error(`失敗 ${video.id}: ${message}`)
      }
    }
  } finally {
    // 中止したときは、固まったブラウザを待たずに終わる（下の process.exit で一緒に終わる）
    if (guard.alert() === null) await browser?.close()
  }

  // 全動画の長さとチャプターの時刻を、アプリが読む JSON に書き出す（--only のときは他の動画も既存のマニフェストから）
  if (failed.length === 0) await writeTimelineJson(all, manifests)

  console.log(
    `動画: ${toRecord.length - failed.length}/${toRecord.length} 本を録画、全体 ${videos.length} 本（入力が同じ ${videos.length - toRecord.length} 本は前回のまま。同時 ${concurrency} 本、出力先 ${VIDEO_DIR}）`
  )
  if (failed.length > 0) {
    console.error(`録画に失敗した動画:\n${failed.map((f) => `  - ${f}`).join('\n')}`)
    process.exitCode = 1
  }
  const alert = guard.alert()
  if (alert !== null) {
    console.error(formatAlert(alert, ci))
    process.exit(1)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

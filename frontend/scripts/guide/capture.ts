/**
 * 遊び方ガイドのスクリーンショットを撮影する。
 *
 * 使い方: npm run guide:capture [-- --all | --only <id> [--candidates] [--accept]]
 *   既定では、入力の指紋が前回と同じで画像もある画像は撮らない（fingerprint.ts）
 *   --all: 指紋に関わらず全数を撮る
 *   --candidates: 注釈ごとに、丸数字の 8 つの置き場所と今の余白を描いた確認用の画像を
 *     candidates/<id>-<番号>.png に書き出す
 *   --accept: 手動調整（adjust）の記録を、今の要素の大きさで記録し直す
 * 接続先は環境変数 BASE_URL（既定 http://localhost:8080）。
 * アプリは dev サーバーか、VITE_GUIDE_SCENARIOS=true でビルドしたものを使う。
 */
import { access, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { format, resolveConfig } from 'prettier'
import { allGuideShots } from '../../src/guide/shots'
import { GUIDE_VIEWPORT } from '../../src/guide/config'
import type { GuideShot, GuideTarget } from '../../src/guide/types'
import { CHANNEL_TOLERANCE, compareImages, NOISE_PIXELS } from './compare'
import { regionFromCellCounts } from './region'
import { mapWithConcurrency, resolveConcurrency } from './concurrency'
import type { AdjustLock, AdjustRecord } from './annotation-adjust'
import { runChecks, type CheckContext, type Finding } from './checks'
import {
  buildEntry,
  formatConsoleReport,
  mergeReport,
  normalizeReport,
  shotDefinitionHash,
  type AnnotationReport
} from './annotation-report'
import { captureWithAnnotations, visibleBox } from './highlight'
import { appFingerprint, planCapture, shotInputFingerprint } from './fingerprint'
import { formatMetrics, summarizeMetrics } from './metrics'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:8080'
const OUT_DIR = fileURLToPath(new URL('../../public/guide/images/', import.meta.url))
/** 注釈の品質の報告（画像ごとの内容定義のハッシュと警告）。人が確かめる「要確認」の画像の一覧になる */
const REPORT_PATH = fileURLToPath(new URL('./annotation-report.json', import.meta.url))
/** 手動調整（adjust）を入れたときの要素の大きさの記録。見直しの知らせに使う */
const LOCK_PATH = fileURLToPath(new URL('./annotation-adjust.lock.json', import.meta.url))
/** 確認用の候補の画像の出力先（コミットしない） */
const CANDIDATES_DIR = fileURLToPath(new URL('./candidates/', import.meta.url))

interface CaptureOptions {
  lock: Record<string, AdjustRecord>
  accept: boolean
  candidates: boolean
}

interface CaptureResult {
  /** 検査に渡す測定値（層 4 の変化は撮影の後に足す） */
  context: Omit<CheckContext, 'change'>
  lock: Record<string, AdjustRecord>
}
/** 撮影ごとの差分を防ぐための固定時刻 */
const FIXED_TIME = new Date('2026-12-10T21:00:00+09:00')
const TIMEOUT_MS = 15_000

function toLocator(page: Page, target: GuideTarget): Locator {
  return 'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })
}

async function capture(
  browser: Browser,
  shot: GuideShot,
  path: string,
  options: CaptureOptions
): Promise<CaptureResult> {
  // 履歴などの保存内容が次の撮影に残らないよう、1 枚ごとにコンテキストを作り直す
  const context = await browser.newContext({
    viewport: { ...GUIDE_VIEWPORT },
    reducedMotion: 'reduce',
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo'
  })
  try {
    context.setDefaultTimeout(TIMEOUT_MS)
    const page = await context.newPage()
    await page.clock.setFixedTime(FIXED_TIME)

    const url = new URL('/', BASE_URL)
    url.searchParams.set('scenario', shot.scenario)
    const response = await page.goto(url.href)
    if (!response?.ok()) {
      throw new Error(`${url.href} を開けませんでした（HTTP ${response?.status() ?? '応答なし'}）`)
    }

    for (const action of shot.actions ?? []) {
      if (action.type === 'click') {
        await toLocator(page, action.target).click()
      } else {
        await page.keyboard.press(action.key)
      }
    }

    // クリックした位置のホバー表示が写らないように、ポインターを画面の隅へ移す
    await page.mouse.move(0, 0)

    const highlights = shot.highlights.map(({ target, label, adjust, expect }) => ({
      locator: toLocator(page, target),
      label,
      adjust,
      expect
    }))
    // スクロールする欄の中で隠れている要素（対局履歴の削除ボタンなど）だけを画面に出す。
    // 一部でも見えている要素ではスクロールしない。長い一覧を出そうとしてスクロールすると、
    // 同じ欄の上にある別の注釈対象（統計など）が画面の外に出てしまうため
    for (const { locator } of highlights) {
      if ((await visibleBox(locator)) === null) {
        await locator.scrollIntoViewIfNeeded()
      }
    }

    return await captureWithAnnotations(page, highlights, path, {
      shotId: shot.id,
      lock: options.lock,
      accept: options.accept,
      candidatesPath: options.candidates ? `${CANDIDATES_DIR}${shot.id}.png` : undefined
    })
  } finally {
    await context.close()
  }
}

const exists = (path: string) =>
  access(path).then(
    () => true,
    () => false
  )

/**
 * 撮影して、前の画像との違いが描画の揺れ程度なら前の画像を残す。
 * 違いが大きいとき（画面が変わったとき）だけ置き換える。
 * 前の画像との比較と、前回の内容定義のハッシュを使って、全層の検査を動かす
 */
async function captureAndKeepIfSame(
  browser: Browser,
  shot: GuideShot,
  previousDefinition: string | undefined,
  options: CaptureOptions
): Promise<{
  result: 'updated' | 'unchanged'
  findings: Finding[]
  lock: Record<string, AdjustRecord>
}> {
  const path = `${OUT_DIR}${shot.id}.png`
  const fresh = `${OUT_DIR}${shot.id}.new.png`
  const { context, lock } = await capture(browser, shot, fresh, options).catch(
    async (error: unknown) => {
      // 失敗したときに一時ファイルを残さない
      await rm(fresh, { force: true })
      throw error
    }
  )
  const hasPrevious = await exists(path)
  const comparison = hasPrevious
    ? await compareImages(browser, path, fresh, CHANNEL_TOLERANCE).catch(async (error: unknown) => {
        await rm(fresh, { force: true })
        throw error
      })
    : null
  const different = comparison?.different ?? null
  const same = different !== null && different <= NOISE_PIXELS
  if (same) await rm(fresh)
  else await rename(fresh, path)
  const findings = runChecks({
    ...context,
    change: {
      definition: shotDefinitionHash(shot),
      previousDefinition,
      changedRatio:
        different === null
          ? null
          : Math.min(1, different / (GUIDE_VIEWPORT.width * GUIDE_VIEWPORT.height)),
      unchanged: same,
      changedRegion: comparison?.cells
        ? regionFromCellCounts(comparison.cells, GUIDE_VIEWPORT)
        : null
    }
  })
  return { result: same ? 'unchanged' : 'updated', findings, lock }
}

/** リポジトリの整形の決まり（Prettier）に合わせて JSON を書き出す */
async function writeJson(path: string, value: unknown): Promise<void> {
  const options = (await resolveConfig(path)) ?? {}
  await writeFile(path, await format(JSON.stringify(value), { ...options, parser: 'json' }))
}

const readJson = <T>(path: string, fallback: T): Promise<T> =>
  readFile(path, 'utf8').then(
    (text) => JSON.parse(text) as T,
    () => fallback
  )

/** 報告を読み、今回撮った画像の分だけ差し替えて、id の順に書き出す（--only でも他の画像の結果は残す） */
async function writeReport(results: AnnotationReport, allIds: string[]): Promise<AnnotationReport> {
  const previous = normalizeReport(await readJson<unknown>(REPORT_PATH, {}))
  const merged = mergeReport(previous, results, allIds)
  await writeJson(REPORT_PATH, merged)
  return merged
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      only: { type: 'string' },
      all: { type: 'boolean', default: false },
      candidates: { type: 'boolean', default: false },
      accept: { type: 'boolean', default: false },
      concurrency: { type: 'string' }
    }
  })
  // 同時に撮る枚数。画像は 1 枚ごとに別の閲覧状態で撮るので、並列でも互いに干渉しない
  const concurrency = resolveConcurrency({
    cli: values.concurrency,
    env: process.env.GUIDE_CONCURRENCY,
    envName: 'GUIDE_CONCURRENCY',
    fallback: Math.min(4, availableParallelism())
  })
  if ((values.candidates || values.accept) && values.only === undefined) {
    throw new Error('--candidates と --accept は --only <id> と一緒に指定してください')
  }

  const allShots = allGuideShots()
  const selected = allShots.filter((shot) => values.only === undefined || shot.id === values.only)

  if (selected.length === 0) {
    throw new Error(
      values.only === undefined
        ? '撮影対象がありません'
        : `--only で指定した id がありません: ${values.only}`
    )
  }

  const failed: string[] = []
  const results: AnnotationReport = {}
  const previousLock = await readJson<AdjustLock>(LOCK_PATH, {})
  // 前回の報告（層 4 の「内容定義と画像の変化の食い違い」の検査と、撮る画像の判断に使う）
  const previousReport = normalizeReport(await readJson<unknown>(REPORT_PATH, {}))
  // 入力の指紋を計算し、撮る画像を決める。--only の画像と --all は必ず撮る
  const appHash = appFingerprint(fileURLToPath(new URL('../../', import.meta.url)))
  const fingerprints = Object.fromEntries(
    selected.map((shot) => [shot.id, shotInputFingerprint(shot, appHash)])
  )
  const existingImages = new Set<string>()
  for (const shot of selected) {
    if (await exists(`${OUT_DIR}${shot.id}.png`)) existingImages.add(shot.id)
  }
  const plan = planCapture(
    selected,
    fingerprints,
    previousReport,
    existingImages,
    values.all || values.only !== undefined
  )
  const shots = plan.capture
  const nextLock: AdjustLock = {}
  const startedAt = Date.now()
  const browser = shots.length > 0 ? await chromium.launch() : null
  try {
    if (browser)
      await mapWithConcurrency(shots, concurrency, async (shot) => {
        try {
          const { result, findings, lock } = await captureAndKeepIfSame(
            browser,
            shot,
            previousReport[shot.id]?.definition,
            {
              lock: previousLock[shot.id] ?? {},
              accept: values.accept,
              candidates: values.candidates
            }
          )
          results[shot.id] = buildEntry(shotDefinitionHash(shot), findings, fingerprints[shot.id])
          if (Object.keys(lock).length > 0) nextLock[shot.id] = lock
          console.log(`${result === 'updated' ? '更新' : '同じ'} ${shot.id}`)
          // エラー段階の指摘は撮影を止める（画像と報告は残し、最後に失敗として終わる）
          if (findings.some((f) => f.level === 'error')) {
            failed.push(shot.id)
            console.error(`エラー ${shot.id}:`)
            for (const f of findings.filter((f) => f.level === 'error')) {
              console.error(`  ${f.message}（${f.check}）`)
            }
          }
        } catch (error) {
          failed.push(shot.id)
          // 失敗した画像の記録は前回のまま残す
          if (previousLock[shot.id]) nextLock[shot.id] = previousLock[shot.id]
          console.error(`失敗 ${shot.id}:`, error instanceof Error ? error.message : error)
        }
      })
  } finally {
    await browser?.close()
  }
  // 並列のため終わった順に積まれるので、画像の順に並べ直す
  const order = new Map(shots.map((shot, index) => [shot.id, index]))
  failed.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0))

  console.log(
    `撮影: ${shots.length - failed.length}/${shots.length} 枚を撮影、全体 ${allShots.length} 枚（入力が同じ ${plan.skip.length} 枚は前回のまま。同時 ${concurrency} 枚、出力先 ${OUT_DIR}）`
  )
  const report = await writeReport(
    results,
    allShots.map((shot) => shot.id)
  )
  const shotIds = new Set(shots.map((s) => s.id))
  // 調整の記録: 今回撮った画像は差し替え、撮っていない画像（--only のとき）は前回のまま残す
  const lockOut: AdjustLock = {}
  for (const { id } of allShots) {
    const entry = shotIds.has(id) ? nextLock[id] : previousLock[id]
    if (entry) lockOut[id] = entry
  }
  await writeJson(LOCK_PATH, lockOut)
  if (values.candidates && failed.length === 0) {
    console.log(`候補の画像: ${CANDIDATES_DIR}${values.only}-<番号>.png`)
  }
  for (const line of formatConsoleReport(report, allShots.length)) console.log(line)
  // 計測の要約（#40）。今回撮った画像の分だけを数える
  const imageBytes = await Promise.all(
    shots.map((shot) =>
      stat(`${OUT_DIR}${shot.id}.png`).then(
        (s) => s.size,
        () => 0
      )
    )
  )
  console.log(
    formatMetrics(
      summarizeMetrics({
        shots: shots.length,
        failed: failed.length,
        elapsedMs: Date.now() - startedAt,
        imageBytes,
        findings: shots.map((shot) => report[shot.id]?.findings ?? []),
        adjustCount: shots.flatMap((shot) => shot.highlights.filter((h) => h.adjust)).length
      })
    )
  )
  console.log(`報告: ${REPORT_PATH}`)
  if (failed.length > 0) {
    throw new Error(`撮影に失敗しました: ${failed.join(', ')}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

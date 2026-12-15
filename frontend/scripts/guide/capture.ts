/**
 * 遊び方ガイドのスクリーンショットを撮影する。
 *
 * 使い方: npm run guide:capture [-- --only <id>]
 * 接続先は環境変数 BASE_URL（既定 http://localhost:8080）。
 * アプリは dev サーバーか、VITE_GUIDE_SCENARIOS=true でビルドしたものを使う。
 */
import { access, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { format, resolveConfig } from 'prettier'
import { GUIDE } from '../../src/guide/content'
import { GUIDE_VIEWPORT, type GuideShot, type GuideTarget } from '../../src/guide/types'
import { CHANNEL_TOLERANCE, countDifferentPixels, NOISE_PIXELS } from './compare'
import type { AnnotationWarning } from './annotation-quality'
import { captureWithAnnotations, visibleBox } from './highlight'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:8080'
const OUT_DIR = fileURLToPath(new URL('../../public/guide/images/', import.meta.url))
/** 注釈の品質の報告（画像ごとの警告）。人が確かめる「要確認」の画像の一覧になる */
const REPORT_PATH = fileURLToPath(new URL('./annotation-report.json', import.meta.url))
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
  path: string
): Promise<AnnotationWarning[]> {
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

    const highlights = shot.highlights.map(({ target, label }) => ({
      locator: toLocator(page, target),
      label
    }))
    // スクロールする欄の中で隠れている要素（対局履歴の削除ボタンなど）だけを画面に出す。
    // 一部でも見えている要素ではスクロールしない。長い一覧を出そうとしてスクロールすると、
    // 同じ欄の上にある別の注釈対象（統計など）が画面の外に出てしまうため
    for (const { locator } of highlights) {
      if ((await visibleBox(locator)) === null) {
        await locator.scrollIntoViewIfNeeded()
      }
    }

    return await captureWithAnnotations(page, highlights, path)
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
 * 違いが大きいとき（画面が変わったとき）だけ置き換える
 */
async function captureAndKeepIfSame(
  browser: Browser,
  shot: GuideShot
): Promise<{ result: 'updated' | 'unchanged'; warnings: AnnotationWarning[] }> {
  const path = `${OUT_DIR}${shot.id}.png`
  const fresh = `${OUT_DIR}${shot.id}.new.png`
  const warnings = await capture(browser, shot, fresh)
  const same =
    (await exists(path)) &&
    (await countDifferentPixels(browser, path, fresh, CHANNEL_TOLERANCE).catch(
      async (error: unknown) => {
        await rm(fresh, { force: true })
        throw error
      }
    )) <= NOISE_PIXELS
  if (same) {
    await rm(fresh)
    return { result: 'unchanged', warnings }
  }
  await rename(fresh, path)
  return { result: 'updated', warnings }
}

type Report = Record<string, string[]>

/** 報告を読み、今回撮った画像の分だけ差し替えて、id の順に書き出す（--only でも他の画像の結果は残す） */
async function writeReport(results: Report, allIds: string[]): Promise<Report> {
  const previous: Report = await readFile(REPORT_PATH, 'utf8').then(
    (text) => JSON.parse(text) as Report,
    () => ({})
  )
  const merged: Report = {}
  for (const id of allIds) {
    const warnings = results[id] ?? previous[id]
    if (warnings && warnings.length > 0) merged[id] = warnings
  }
  // リポジトリの整形の決まり（Prettier）に合わせて書き出す
  const options = (await resolveConfig(REPORT_PATH)) ?? {}
  await writeFile(REPORT_PATH, await format(JSON.stringify(merged), { ...options, parser: 'json' }))
  return merged
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' } } })

  const allShots = GUIDE.sections
    .flatMap((section) => section.steps)
    .flatMap((step) => (step.shot ? [step.shot] : []))
  const shots = allShots.filter((shot) => values.only === undefined || shot.id === values.only)

  if (shots.length === 0) {
    throw new Error(
      values.only === undefined
        ? '撮影対象がありません'
        : `--only で指定した id がありません: ${values.only}`
    )
  }

  const failed: string[] = []
  const results: Report = {}
  const browser = await chromium.launch()
  try {
    for (const shot of shots) {
      try {
        const { result, warnings } = await captureAndKeepIfSame(browser, shot)
        results[shot.id] = warnings.map((w) => w.message)
        console.log(`${result === 'updated' ? '更新' : '同じ'} ${shot.id}`)
      } catch (error) {
        failed.push(shot.id)
        console.error(`失敗 ${shot.id}:`, error instanceof Error ? error.message : error)
      }
    }
  } finally {
    await browser.close()
  }

  console.log(`撮影: ${shots.length - failed.length}/${shots.length} 枚（出力先 ${OUT_DIR}）`)
  const report = await writeReport(
    results,
    allShots.map((shot) => shot.id)
  )
  const review = Object.entries(report)
  console.log(`要確認: ${review.length}/${allShots.length} 枚（${REPORT_PATH}）`)
  for (const [id, messages] of review) {
    for (const message of messages) console.log(`  ${id}: ${message}`)
  }
  if (failed.length > 0) {
    throw new Error(`撮影に失敗しました: ${failed.join(', ')}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

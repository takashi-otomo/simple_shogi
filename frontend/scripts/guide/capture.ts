/**
 * 遊び方ガイドのスクリーンショットを撮影する。
 *
 * 使い方: npm run guide:capture [-- --only <id>]
 * 接続先は環境変数 BASE_URL（既定 http://localhost:8080）。
 * アプリは dev サーバーか、VITE_GUIDE_SCENARIOS=true でビルドしたものを使う。
 */
import { access, rename, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium, type Browser, type Locator, type Page } from 'playwright'
import { GUIDE } from '../../src/guide/content'
import { GUIDE_VIEWPORT, type GuideShot, type GuideTarget } from '../../src/guide/types'
import { CHANNEL_TOLERANCE, countDifferentPixels, NOISE_PIXELS } from './compare'
import { captureWithAnnotations, visibleBox } from './highlight'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:8080'
const OUT_DIR = fileURLToPath(new URL('../../public/guide/images/', import.meta.url))
/** 撮影ごとの差分を防ぐための固定時刻 */
const FIXED_TIME = new Date('2026-12-10T21:00:00+09:00')
const TIMEOUT_MS = 15_000

function toLocator(page: Page, target: GuideTarget): Locator {
  return 'css' in target
    ? page.locator(target.css)
    : page.getByRole(target.role, { name: target.name, exact: target.exact })
}

async function capture(browser: Browser, shot: GuideShot, path: string): Promise<void> {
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

    await captureWithAnnotations(page, highlights, path)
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
): Promise<'updated' | 'unchanged'> {
  const path = `${OUT_DIR}${shot.id}.png`
  const fresh = `${OUT_DIR}${shot.id}.new.png`
  await capture(browser, shot, fresh)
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
    return 'unchanged'
  }
  await rename(fresh, path)
  return 'updated'
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { only: { type: 'string' } } })

  const shots = GUIDE.sections
    .flatMap((section) => section.steps)
    .flatMap((step) => (step.shot ? [step.shot] : []))
    .filter((shot) => values.only === undefined || shot.id === values.only)

  if (shots.length === 0) {
    throw new Error(
      values.only === undefined
        ? '撮影対象がありません'
        : `--only で指定した id がありません: ${values.only}`
    )
  }

  const failed: string[] = []
  const browser = await chromium.launch()
  try {
    for (const shot of shots) {
      try {
        const result = await captureAndKeepIfSame(browser, shot)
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
  if (failed.length > 0) {
    throw new Error(`撮影に失敗しました: ${failed.join(', ')}`)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})

/** CPU との対局（#200・#202・#208）の E2E テスト。CPU は本物の Web Worker で考える */
import { expect, test, type Page } from '@playwright/test'

const cells = (page: Page) => page.getByRole('grid', { name: '将棋盤' }).getByRole('button')
const kifu = (page: Page) => page.getByRole('list', { name: '棋譜' }).getByRole('listitem')

async function startCpuGame(page: Page, side: '先手' | '後手' | '振り駒') {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU' }).check()
  await dialog.getByRole('radio', { name: '段階 3' }).check()
  await dialog.getByLabel('CPU の戦法').selectOption('棒銀')
  await dialog.getByLabel('あなたの手番').selectOption(side)
  await dialog.getByRole('button', { name: '対局を始める' }).click()
}

test('先手で指すと、CPU が考えて指し返す', async ({ page }) => {
  await startCpuGame(page, '先手')
  await expect(page.getByText('CPU 段階3')).toBeVisible()
  await page.getByRole('button', { name: '７七 先手の歩' }).click()
  await page.getByRole('button', { name: '７六', exact: true }).click()
  await expect(page.getByText('CPU が考えています')).toBeVisible()
  await expect(kifu(page)).toHaveCount(2)
  await expect(page.getByText('先手の番です')).toBeVisible()
})

test('後手なら CPU から指し、盤は自分の駒が手前になる。下から上へ指せる', async ({ page }) => {
  await startCpuGame(page, '後手')
  await expect(cells(page).first()).toHaveAccessibleName(/^１九/)
  await expect(kifu(page)).toHaveCount(1)

  const from = page.getByRole('button', { name: '３三 後手の歩' })
  const to = page.getByRole('button', { name: '３四', exact: true })
  const [a, b] = [await from.boundingBox(), await to.boundingBox()]
  expect(b!.y).toBeLessThan(a!.y)
  await from.click()
  await to.click()
  await expect(kifu(page)).toHaveCount(3)
})

test('振り駒の結果を知らせる', async ({ page }) => {
  await startCpuGame(page, '振り駒')
  await expect(page.getByText('振り駒の結果')).toBeVisible()
  await expect(page.getByText(/あなたは(先手|後手)です/)).toBeVisible()
})

test('CPU が駒を落とすと、CPU が先に指す', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU' }).check()
  await dialog.getByLabel('手合割').selectOption('六枚落ち')
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(kifu(page)).toHaveCount(1)
  await expect(cells(page).first()).toHaveAccessibleName(/^９一/)
  await expect(page.getByText('下手の番です')).toBeVisible()
})

test('投了すると CPU の勝ちになり、履歴に CPU の段階が残る', async ({ page }) => {
  await startCpuGame(page, '先手')
  await page.getByRole('button', { name: '投了' }).click()
  await page.getByRole('button', { name: '投了する' }).click()
  await expect(page.getByRole('dialog', { name: 'CPU の勝ち' })).toBeVisible()
  await page.getByRole('button', { name: '盤面を見る' }).click()
  const history = page.getByRole('region', { name: '対局履歴' })
  await expect(history.getByText('CPU の勝ち（投了）')).toBeVisible()
  await expect(history.getByText('CPU 段階3')).toBeVisible()
})

test('スマホ幅でも、開始ダイアログの難易度が横にはみ出さない', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU' }).check()
  const box = await dialog.getByRole('radio', { name: '段階 10' }).boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  // どの段階の説明も 1 行で、「弱い」「強い」を押し出さない
  for (let level = 1; level <= 10; level += 1) {
    await dialog.getByRole('radio', { name: `段階 ${level}`, exact: true }).check()
    const scale = dialog.locator('.game-start-settings__scale')
    expect(await scale.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    expect((await scale.boundingBox())!.height).toBeLessThan(24)
  }
})

test('最小の画面（1280×720）でも、CPU の設定と「対局を始める」が画面に収まる', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU' }).check()
  await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('heading', { name: '対局を始めますか？' })).toBeInViewport({
    ratio: 1
  })
})

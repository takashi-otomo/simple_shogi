/**
 * 棋譜の書き出しと対局の再生の E2E テスト（ロードマップのフェーズ 1）。
 * 期待値は docs/feature-spec.md の 8-6〜8-8 に合わせる。
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { cell, kifu, move, openFresh, startGame } from './helpers'

const header = (page: Page): Locator => page.getByRole('banner')
const kifuPanel = (page: Page): Locator => page.getByRole('region', { name: '棋譜', exact: true })

/** ▲７六歩 △３四歩 ▲２二角成 △同銀 を指して先手が投了する */
async function playAndResign(page: Page): Promise<void> {
  await move(page, '７七', '７六')
  await move(page, '３三', '３四')
  await move(page, '８八', '２二', true)
  await move(page, '３一', '２二')
  await header(page).getByRole('button', { name: '投了', exact: true }).click()
  await page
    .getByRole('dialog', { name: '先手が投了しますか？' })
    .getByRole('button', { name: '投了する' })
    .click()
  await page
    .getByRole('dialog', { name: '後手の勝ち' })
    .getByRole('button', { name: '盤面を見る' })
    .click()
}

test.beforeEach(async ({ page }) => {
  await openFresh(page)
  await startGame(page)
})

test('指す前は書き出せず、指すと KIF をファイルに保存できる', async ({ page }) => {
  const save = kifuPanel(page).getByRole('button', { name: '棋譜を保存' })
  await expect(save).toBeDisabled()
  await move(page, '７七', '７六')
  await expect(save).toBeEnabled()

  const downloadPromise = page.waitForEvent('download')
  await save.click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(/^shogi_\d{8}_\d{4}\.kifu$/)
  const path = await download.path()
  const { readFile } = await import('node:fs/promises')
  const text = await readFile(path, 'utf-8')
  expect(text).toContain('手合割：平手')
  expect(text).toContain('   1 ７六歩(77)')
})

test('終局した対局を対局履歴から再生し、局面を行き来できる', async ({ page }) => {
  await playAndResign(page)
  expect(await kifu(page)).toEqual(['▲７六歩', '△３四歩', '▲２二角成', '△同銀'])

  await page.getByRole('button', { name: /の対局を再生$/ }).click()
  const replay = page.getByRole('dialog', { name: '対局の再生' })
  await expect(replay).toContainText('4手目 △同銀')
  await expect(replay.getByRole('button', { name: '1手進む' })).toBeDisabled()

  await replay.getByRole('button', { name: '最初へ' }).click()
  await expect(replay).toContainText('開始局面')
  await expect(replay.getByRole('button', { name: '８八 先手の角' })).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(replay).toContainText('3手目 ▲２二角成')
  await expect(replay.getByRole('button', { name: '２二 先手の馬' })).toBeVisible()

  await replay.getByRole('button', { name: '閉じる' }).click()
  await expect(replay).toBeHidden()
  // 再生しても、いまの盤面（同銀のあと）は変わらない
  await expect(cell(page, '２二')).toHaveAttribute('aria-label', '２二 後手の銀')
})

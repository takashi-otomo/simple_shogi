/** 一覧・選んだ駒・画面の切り替えの動き。端末の設定と「動き なし」では動かさない */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { cell, modePicker, openFresh, pickMode, startGame } from './helpers'

/** 要素に付いている、名前のある動き */
const animations = (target: Locator) =>
  target.evaluate((el) => {
    const { animationName, animationDelay } = getComputedStyle(el)
    return { name: animationName, delay: animationDelay }
  })

const openPicker = async (page: Page) => {
  await pickMode(page, 'ストーリー')
  await page.getByRole('button', { name: '相手を変える' }).click()
  return page.locator('.character-picker__list > li')
}

test('相手の一覧は、1 段ごとに 50 ミリ秒ずらして出す', async ({ page }) => {
  await openFresh(page)
  const cards = await openPicker(page)
  expect(await animations(cards.nth(0))).toEqual({ name: 'motion-rise', delay: '0s' })
  expect(await animations(cards.nth(5))).toEqual({ name: 'motion-rise', delay: '0.05s' })
  // 選んだ後も、設定の画面に戻って、選んだ相手が出る
  await page.locator('.character-card').nth(1).click()
  await expect(page.getByTestId('cpu-profile').locator('strong')).toBeVisible()
  await expect(page.getByRole('dialog', { name: '相手を選ぶ' })).toHaveCount(0)
})

test('選んだ駒は少し大きくなり、選ぶのをやめると戻る', async ({ page }) => {
  await openFresh(page)
  await startGame(page)
  const piece = cell(page, '７七').locator('.piece')
  await cell(page, '７七').click()
  await expect(piece).toHaveCSS('scale', '1.1')
  await cell(page, '７七').click()
  await expect(piece).toHaveCSS('scale', 'none')
})

test('端末の「動きを減らす」設定では、一覧を動かさない', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openFresh(page)
  expect((await animations(page.locator('.mode-picker__mode').first())).name).toBe('none')
  expect((await animations((await openPicker(page)).nth(5))).name).toBe('none')
})

test('「動き なし」では、一覧を動かさない', async ({ page }) => {
  await openFresh(page)
  await modePicker(page).getByRole('button', { name: '閉じる' }).click()
  await page.getByRole('button', { name: '駒の動き' }).click()
  await page.getByRole('button', { name: '対局を始める' }).click()
  expect((await animations(page.locator('.mode-picker__mode').first())).name).toBe('none')
})

import { expect, test, type Page } from '@playwright/test'
import { pickMode } from './helpers'

const openWith = async (page: Page, settings: object, query = '?stories=all') => {
  await page.addInitScript(
    (value) => localStorage.setItem('shogi_game_settings_v1', JSON.stringify(value)),
    settings
  )
  await page.goto(`/${query}`)
  await pickMode(page, 'ストーリー')
}
const story = { opponent: 'cpu', mode: 'story', cpu: { side: 'sente' } }

/** 開いているダイアログが、画面からはみ出していないこと */
async function expectFits(page: Page) {
  const box = (await page.getByRole('dialog').boundingBox())!
  const { width, height } = page.viewportSize()!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(width)
  expect(box.y + box.height).toBeLessThanOrEqual(height)
  expect(
    await page.getByRole('dialog').evaluate((dialog) => dialog.scrollWidth - dialog.clientWidth)
  ).toBeLessThanOrEqual(0)
}

test('準備中のストーリーは、ふだんの画面に出ない', async ({ page }) => {
  await openWith(page, { ...story, story: 'apartment' }, '')
  await expect(page.getByTestId('cpu-profile')).toContainText('フウタ')
  await page.getByRole('button', { name: 'ストーリーを変える' }).click()
  await expect(page.getByRole('button', { name: /澄浜女子高校の文化祭/ })).toBeVisible()
  await expect(page.getByRole('button', { name: /古いアパート/ })).toHaveCount(0)
})

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 360, height: 640 }
]) {
  test(`キーボードだけで、ストーリーを変えて対局できる（${viewport.width}×${viewport.height}）`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await openWith(page, story, '')
    await expectFits(page)
    const change = page.getByRole('button', { name: 'ストーリーを変える' })
    await change.focus()
    await change.press('Enter')
    await expectFits(page)
    const school = page.getByRole('button', { name: /澄浜女子高校の文化祭/ })
    await expect(school).toHaveAttribute('aria-pressed', 'false')
    await school.focus()
    await school.press('Enter')
    await expect(page.getByTestId('cpu-profile')).toContainText('てまり')
    await expectFits(page)
    await page.getByRole('button', { name: '対局を始める' }).last().press('Enter')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByText('てまり（レベル 1）')).toBeVisible()
  })
}

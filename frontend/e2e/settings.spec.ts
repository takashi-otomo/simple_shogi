/**
 * 対局の設定・時間切れ・音の E2E テスト（ロードマップのフェーズ 2）。
 * 期待値は docs/feature-spec.md の 7-6〜7-9 に合わせる。
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { openFresh } from './helpers'

const startDialog = (page: Page): Locator =>
  page.getByRole('dialog', { name: '対局を始めますか？' })
const plate = (page: Page, side: 'sente' | 'gote'): Locator =>
  page.locator(`.player-band--${side} .player-plate`)

test('名前と持ち時間を選んで始めると表示に出て、再読み込みしても設定が残る', async ({ page }) => {
  await openFresh(page)
  const dialog = startDialog(page)
  await dialog.getByLabel('先手の名前').fill('山田')
  await dialog.getByLabel('持ち時間').selectOption('600')
  await dialog.getByLabel('秒読み').selectOption('30')
  await expect(dialog).toContainText('持ち時間 10分、使い切ったら 1 手 30 秒以内（秒読み）')
  await dialog.getByRole('button', { name: '対局を始める' }).click()

  await expect(plate(page, 'sente')).toContainText('山田')
  await expect(plate(page, 'sente')).toContainText('秒読み 30秒')
  await expect(plate(page, 'gote')).toContainText('後手')

  await page.reload()
  await expect(startDialog(page).getByLabel('先手の名前')).toHaveValue('山田')
  await expect(startDialog(page).getByLabel('秒読み')).toHaveValue('30')
})

test('切れ負けで持ち時間を使い切ると、時間切れで終局して履歴に残る', async ({ page }) => {
  await page.clock.install()
  await openFresh(page)
  await startDialog(page).getByLabel('持ち時間').selectOption('300')
  await startDialog(page).getByRole('button', { name: '対局を始める' }).click()

  await page.clock.runFor(299_000)
  await expect(plate(page, 'sente')).toContainText('0:01')
  await expect(plate(page, 'sente')).toHaveAttribute('data-low-time', 'true')
  await page.clock.runFor(2_000)

  const result = page.getByRole('dialog', { name: '後手の勝ち' })
  await expect(result).toContainText('先手の持ち時間が切れました。')
  await result.getByRole('button', { name: '盤面を見る' }).click()
  await expect(page.getByText('後手の勝ち（時間切れ）')).toBeVisible()
})

test('ヘッダーの「音」で切り替えると、再読み込みしても残る', async ({ page }) => {
  await openFresh(page)
  await startDialog(page).getByRole('button', { name: 'キャンセル' }).click()
  const toggle = page.getByRole('banner').getByRole('button', { name: '音' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await expect(toggle).toHaveText('音 なし')
  await page.reload()
  await expect(page.getByRole('banner').getByRole('button', { name: '音' })).toHaveAttribute(
    'aria-pressed',
    'false'
  )
})

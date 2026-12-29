/**
 * 対局の設定・時間切れ・音の E2E テスト（ロードマップのフェーズ 2）。
 * 期待値は docs/feature-spec.md の 7-6〜7-9 に合わせる。
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { modePicker, openFresh, pickMode } from './helpers'

/** 対人戦の設定を開く */
const openSetup = async (page: Page) => {
  await openFresh(page)
  return pickMode(page, '対人戦')
}
const plate = (page: Page, side: 'sente' | 'gote'): Locator =>
  page.locator(`.player-band--${side} .player-plate`)

test('名前と持ち時間を選んで始めると表示に出て、再読み込みしても設定が残る', async ({ page }) => {
  const dialog = await openSetup(page)
  await dialog.getByLabel('先手の名前').fill('山田')
  await dialog.getByLabel('持ち時間').selectOption('600')
  await dialog.getByLabel('秒読み').selectOption('30')
  await expect(dialog).toContainText('持ち時間 10分、使い切ったら 1 手 30 秒以内（秒読み）')
  await dialog.getByRole('button', { name: '対局を始める' }).click()

  await expect(plate(page, 'sente')).toContainText('山田')
  await expect(plate(page, 'sente')).toContainText('秒読み 30秒')
  await expect(plate(page, 'gote')).toContainText('後手')

  await page.reload()
  const reopened = await pickMode(page, '対人戦')
  await expect(reopened.getByLabel('先手の名前')).toHaveValue('山田')
  await expect(reopened.getByLabel('秒読み')).toHaveValue('30')
})

test('切れ負けで持ち時間を使い切ると、時間切れで終局して履歴に残る', async ({ page }) => {
  await page.clock.install()
  const dialog = await openSetup(page)
  await dialog.getByLabel('持ち時間').selectOption('300')
  await dialog.getByRole('button', { name: '対局を始める' }).click()

  await page.clock.runFor(299_000)
  await expect(plate(page, 'sente')).toContainText('0:01')
  await expect(plate(page, 'sente')).toHaveAttribute('data-low-time', 'true')
  await page.clock.runFor(2_000)

  const result = page.getByRole('dialog', { name: '後手の勝ち' })
  await expect(result).toContainText('先手の持ち時間が切れました。')
  await result.getByRole('button', { name: '盤面を見る' }).click()
  await expect(page.getByText('後手の勝ち（時間切れ）')).toBeVisible()
})

test('秒読みを過ぎると考慮時間を使い、使い切ると時間切れになる', async ({ page }) => {
  await page.clock.install()
  const dialog = await openSetup(page)
  await dialog.getByLabel('秒読み').selectOption('10')
  await dialog.getByLabel('考慮時間').selectOption('3')
  await dialog.getByRole('button', { name: '対局を始める' }).click()

  await page.clock.runFor(1_000)
  await expect(plate(page, 'sente')).toContainText('考慮時間 あと 3回')
  await page.clock.runFor(20_000)
  await expect(plate(page, 'sente')).toContainText('考慮時間')
  await expect(plate(page, 'sente')).toContainText('あと 2回')
  await page.clock.runFor(180_000)
  await expect(page.getByRole('dialog', { name: '後手の勝ち' })).toBeVisible()
})

test('二枚落ちは上手から指し、記録と再生でも駒落ちになる', async ({ page }) => {
  const dialog = await openSetup(page)
  await dialog.getByLabel('手合割').selectOption('二枚落ち')
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(page.getByText('上手の番です')).toBeVisible()
  await page.getByRole('button', { name: '３三 上手の歩' }).click()
  await page.getByRole('button', { name: '３四', exact: true }).click()
  await expect(page.getByText('下手の番です')).toBeVisible()
  await page.getByRole('button', { name: '投了' }).click()
  await page.getByRole('button', { name: '投了する' }).click()
  await page.getByRole('dialog', { name: '上手の勝ち' }).getByText('盤面を見る').click()
  const history = page.getByRole('region', { name: '対局履歴' })
  await expect(history.getByText('二枚落ち')).toBeVisible()
  await history.getByRole('button', { name: /を再生$/ }).click()
  const replay = page.getByRole('dialog', { name: '対局の再生' })
  await expect(replay.getByRole('button', { name: '３四 上手の歩' })).toBeVisible()
  await expect(replay.getByRole('button', { name: '８二', exact: true })).toBeVisible()
})

test('ヘッダーの「音」で切り替えると、再読み込みしても残る', async ({ page }) => {
  await openFresh(page)
  await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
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

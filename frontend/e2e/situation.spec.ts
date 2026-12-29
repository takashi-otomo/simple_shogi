/** 戦況のグラフ（#207）の E2E テスト。形勢を本物の Worker で調べる */
import { expect, test } from '@playwright/test'
import { move, openFresh, startGame } from './helpers'

const record = {
  id: 'game_1',
  startedAt: '2026-12-26T01:00:00.000Z',
  endedAt: '2026-12-26T01:10:00.000Z',
  winner: 'sente',
  endReason: 'checkmate',
  totalMoves: 7,
  elapsedSeconds: 600,
  senteSeconds: 300,
  goteSeconds: 300,
  moves: ['7776', '7162', '8844', '5354', '4462=', '5152', 'silver*53']
}

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 }
]) {
  test(`再生の画面で形勢を調べ、次からはすぐ出る（${viewport.width}×${viewport.height}）`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(
      (value) => {
        if (!localStorage.getItem('shogi_game_history_v2'))
          localStorage.setItem('shogi_game_history_v2', value)
      },
      JSON.stringify([record])
    )

    const open = async () => {
      await page.goto('/')
      await page.getByRole('button', { name: '閉じる', exact: true }).click()
      await page.getByRole('button', { name: /再生/ }).click()
    }
    await open()
    const panel = page.getByRole('region', { name: '形勢' })
    await panel.getByRole('button', { name: '形勢を調べる' }).click()
    await expect(panel.getByText('7手目: ▲ の詰み')).toBeVisible()
    await panel.getByRole('button', { name: '6手目' }).click()
    await expect(page.getByRole('slider', { name: '手数' })).toHaveValue('6')
    await expect(
      page.getByRole('dialog', { name: '対局の再生' }).getByRole('button', { name: '棋譜をコピー' })
    ).toBeInViewport({ ratio: 1 })
    await page.screenshot({ path: test.info().outputPath('situation.png') })

    await open()
    await expect(panel.getByRole('img', { name: /形勢のグラフ/ })).toBeVisible()
  })
}

test('結果から「この一手」を開くと、形勢が動いた手へ移る', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await openFresh(page)
  await startGame(page)
  // 後手が角を取られ、馬を取り返さない
  await move(page, '７七', '７六')
  await move(page, '３三', '３四')
  await move(page, '８八', '２二', true)
  await move(page, '９三', '９四')
  await page.getByRole('banner').getByRole('button', { name: '投了', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '投了する' }).click()
  await page.getByRole('button', { name: 'この一手を見る' }).click()
  const dialog = page.getByRole('dialog', { name: '対局の再生' })
  await expect(dialog.getByText(/^\d手目で形勢が大きく動きました$/)).toBeVisible()
  await expect(dialog.getByRole('slider', { name: '手数' })).not.toHaveValue('0')
  await page.screenshot({ path: test.info().outputPath('key-move.png') })
})

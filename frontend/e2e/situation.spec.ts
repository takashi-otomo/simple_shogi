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

/** 飛車を往復するだけの 48 手。形勢は調べた後の値を持たせ、置き場所と広さだけを見る */
const long = {
  ...record,
  totalMoves: 48,
  moves: Array.from({ length: 48 }, (_, i) => ['2848', '8262', '4828', '6282'][i % 4]),
  analysis: {
    version: 1,
    evaluations: Array.from({ length: 49 }, (_, i) => ({
      score: Math.round(Math.sin(i / 4) * 900)
    }))
  }
}

for (const { width, height, below, graph } of [
  { width: 1440, height: 1120, below: true, graph: 650 },
  { width: 1440, height: 900, below: false, graph: 380 },
  { width: 1280, height: 720, below: false, graph: 380 }
]) {
  test(`形勢のグラフを広く出し、盤と書き出しも同時に見える（${width}×${height}）`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height })
    await page.addInitScript(
      (value) => localStorage.setItem('shogi_game_history_v2', value),
      JSON.stringify([long])
    )
    await page.goto('/')
    await page.getByRole('button', { name: '閉じる', exact: true }).click()
    await page.getByRole('button', { name: /再生/ }).click()

    const dialog = page.getByRole('dialog', { name: '対局の再生' })
    const slider = (await dialog.getByRole('slider', { name: '手数' }).boundingBox())!
    const panel = (await dialog.getByRole('region', { name: '形勢' }).boundingBox())!
    const image = dialog.getByRole('img', { name: /形勢のグラフ/ })
    await expect.poll(async () => (await image.boundingBox())!.width).toBeGreaterThan(graph)
    // 横だけを伸ばし、高さは変えない
    expect((await image.boundingBox())!.height).toBeLessThan(100)
    expect(panel.y > slider.y).toBe(below)
    for (const target of [
      dialog.locator('.board__grid'),
      dialog.getByRole('region', { name: '形勢' }),
      dialog.getByRole('region', { name: '形勢' }).getByText('◆ 大きく動いた手:'),
      dialog.getByRole('button', { name: '棋譜をコピー' })
    ])
      await expect(target).toBeInViewport({ ratio: 1 })

    // 右の端を押すと、最後の手の近くへ移る
    const box = (await image.boundingBox())!
    await dialog.getByRole('button', { name: '最初へ' }).click()
    await image.click({ position: { x: box.width - 6, y: 20 } })
    await expect(dialog.getByRole('slider', { name: '手数' })).toHaveValue('48')
  })
}

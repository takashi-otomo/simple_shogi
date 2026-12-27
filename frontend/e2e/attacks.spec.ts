/** 盤の利きの表示（#149）の E2E テスト */
import { expect, test, type Page } from '@playwright/test'
import { cell, openFresh, startGame } from './helpers'

const toggle = (page: Page) => page.getByRole('banner').getByRole('button', { name: '利き' })
const marks = (page: Page) => page.locator('[data-attack]')

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 390, height: 844 }
]) {
  test(`${viewport.width}×${viewport.height}: 切り替えても盤が動かず、札がマスに収まり、互いに重ならない`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await openFresh(page)
    await startGame(page)
    const board = page.locator('.board__grid')
    const before = await board.boundingBox()
    await expect(marks(page)).toHaveCount(0)

    // スマホの幅では、切り替えは「メニュー」の中にある（#213）
    const compact = viewport.width < 600
    const switchAttacks = async (state?: 'あり') => {
      if (!compact) {
        await toggle(page).click()
        if (state) await expect(toggle(page)).toHaveText(`利き ${state}`)
        return
      }
      await page.getByRole('button', { name: 'メニュー' }).click()
      const menu = page.getByRole('dialog', { name: 'メニュー' })
      const item = menu.getByRole('button', { name: '利き' })
      await item.click()
      if (state) await expect(item).toHaveText(`利き${state}`)
      await menu.getByRole('button', { name: '閉じる' }).click()
    }

    await switchAttacks('あり')
    await expect(cell(page, '５八')).toHaveAccessibleName('５八 先手の利き4')
    expect(await board.boundingBox()).toEqual(before)

    // 角道が開くと、両方の利きがあるマスができる
    await cell(page, '７七').click()
    await cell(page, '７六').click()
    await cell(page, '３三').click()
    await cell(page, '３四').click()
    await expect(cell(page, '２二').locator('[data-attack]')).toHaveText(['▲1', '△2'])
    const problems = await page.locator('.board-cell').evaluateAll((cells) =>
      cells.flatMap((el) => {
        // Firefox は小数の丸めで 0.0001px ほどはみ出すことがある
        const ROUNDING = 0.5
        const outer = el.getBoundingClientRect()
        const [a, b] = [...el.querySelectorAll('[data-attack]')].map((m) =>
          m.getBoundingClientRect()
        )
        const outside = [a, b].some(
          (r) =>
            r &&
            (r.left < outer.left - ROUNDING ||
              r.right > outer.right + ROUNDING ||
              r.top < outer.top - ROUNDING ||
              r.bottom > outer.bottom + ROUNDING)
        )
        const overlap =
          a && b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
        return outside || overlap ? [el.getAttribute('aria-label')] : []
      })
    )
    expect(problems).toEqual([])
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)

    await switchAttacks()
    await expect(marks(page)).toHaveCount(0)
  })
}

test('表示の設定は、詰将棋に切り替えても、再読み込みしても残る', async ({ page }) => {
  await openFresh(page)
  await startGame(page)
  await toggle(page).click()
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await page.getByRole('button', { name: '始める', exact: true }).click()
  await expect(cell(page, '２二')).toHaveAccessibleName('２二 先手の利き1、後手の利き1')
  await page.reload()
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true')
})

for (const width of [1280, 1279]) {
  test(`幅 ${width} の終局後（ボタンが最も多い）でも、ヘッダーが横にはみ出さない`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/?scenario=checkmate')
    await page.getByRole('button', { name: '盤面を見る' }).click()
    const header = page.getByRole('banner')
    const right = await header
      .getByRole('button', { name: '遊び方' })
      .evaluate((el) => el.getBoundingClientRect().right)
    expect(right).toBeLessThanOrEqual(width)
    // モードの切り替えと、対局の操作が重ならない
    const [modes, actions] = await Promise.all(
      ['.app-header__modes', '.app-header__time'].map((s) => header.locator(s).boundingBox())
    )
    const apart = modes!.x + modes!.width <= actions!.x || modes!.y + modes!.height <= actions!.y
    expect(apart).toBe(true)
  })
}

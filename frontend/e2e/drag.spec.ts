/** 駒と持ち駒を、マウスと指でドラッグして動かす（#588） */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { cell, hand, openFresh, startGame } from './helpers'

const center = async (target: Locator) => {
  const box = (await target.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const dragged = (page: Page) => page.locator('.drag-piece')

/** つかんで、離さずに target の上まで運ぶ */
const carry = async (page: Page, source: Locator, target: Locator) => {
  const [from, to] = [await center(source), await center(target)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
}

test('盤の駒を運ぶと、ポインターの真下に付いて大きくなり、離すと指す', async ({ page }) => {
  await openFresh(page)
  await startGame(page)
  await carry(page, cell(page, '７七'), cell(page, '７六'))
  const lift = dragged(page).locator('.drag-piece__lift')
  await expect(lift).toHaveCSS('scale', '1.15')
  await expect(cell(page, '７六')).toHaveAttribute('data-over', 'mouse')
  // 浮き上がり終わった後は、駒の中心がマスの中心に重なる
  const to = await center(cell(page, '７六'))
  await expect
    .poll(async () => {
      const at = await center(dragged(page).locator('.piece'))
      return Math.hypot(at.x - to.x, at.y - to.y)
    })
    .toBeLessThan(1.5)
  await page.mouse.up()
  await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
  await expect(dragged(page)).toHaveCount(0)
  // 離した後のクリックで、別のマスを選ばない
  await expect(page.locator('.board-cell[data-state="selected"]')).toHaveCount(0)
})

test('行けないマスで離すと戻り、選んだまま。盤の外で離すと、選ぶのもやめる', async ({ page }) => {
  await openFresh(page)
  await startGame(page)
  await carry(page, cell(page, '７七'), cell(page, '５五'))
  await page.mouse.up()
  await expect(dragged(page)).toHaveCount(0)
  await expect(cell(page, '７七')).toHaveAttribute('data-state', 'selected')
  await carry(page, cell(page, '７七'), page.getByRole('banner'))
  await page.mouse.up()
  await expect(dragged(page)).toHaveCount(0)
  await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
})

test('持ち駒を盤へ運んで打つ', async ({ page }) => {
  await page.goto('/?scenario=drop')
  const source = hand(page, 'sente', '角')
  await carry(page, source, cell(page, '５五'))
  await page.mouse.up()
  await expect(cell(page, '５五')).toHaveAccessibleName('５五 先手の角')
})

test('「動きを減らす」設定では、大きくせず、離すとすぐに指す', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openFresh(page)
  await startGame(page)
  await carry(page, cell(page, '７七'), cell(page, '７六'))
  await expect(dragged(page).locator('.drag-piece__lift')).toHaveCSS('scale', 'none')
  await page.mouse.up()
  await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
})

test.describe('スマホの指', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true })
  test.skip(({ browserName }) => browserName !== 'chromium', '指の動きを送れるのは Chromium だけ')

  test('ページを動かさずに駒を運び、指に隠れない輪を出して指す', async ({ page }) => {
    await openFresh(page)
    await startGame(page)
    const [from, to] = [await center(cell(page, '７七')), await center(cell(page, '７六'))]
    const client = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) =>
      client.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [at] : [] })
    await touch('touchStart', from)
    await touch('touchMove', { x: from.x, y: from.y - 15 })
    await touch('touchMove', to)
    await expect(dragged(page).locator('.drag-piece__lift')).toHaveCSS('scale', '1.5')
    await expect(cell(page, '７六')).toHaveAttribute('data-over', 'touch')
    expect(
      await cell(page, '７六').evaluate((el) => {
        const ring = parseFloat(getComputedStyle(el, '::after').width)
        return ring / el.getBoundingClientRect().width
      })
    ).toBeGreaterThan(2)
    await touch('touchEnd')
    await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  })
})

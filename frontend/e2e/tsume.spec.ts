import { expect, test, type Page } from '@playwright/test'
import { cell, openFresh, startGame } from './helpers'

/** 開始のダイアログを閉じて、詰将棋に切り替える */
async function openTsume(page: Page) {
  await openFresh(page)
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await begin(page)
  await expect(page.getByRole('region', { name: '詰将棋' })).toBeVisible()
}

/** 開始のダイアログの「始める」を押す */
const begin = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: '始める' }).click()

const press = (page: Page, square: string) => cell(page, square).click()

test('第 1 問を間違えてやり直し、正解して次の問題へ進む', async ({ page }) => {
  await openTsume(page)
  const status = page.getByRole('status')
  const gold = page.getByRole('button', { name: '金 1枚' })

  await gold.click()
  await press(page, '３三')
  await expect(status).toHaveText('まだ相手の玉は詰んでいません。')

  await page.getByRole('button', { name: 'もう一度' }).click()
  await gold.click()
  await press(page, '２二')
  await expect(status).toContainText('正解！ 相手の玉が詰みました。')

  await page.getByRole('button', { name: '次の問題' }).click()
  await begin(page)
  await expect(page.getByRole('heading', { name: '1手詰 第2問' })).toBeVisible()
  await expect(page.getByRole('button', { name: '1手詰 第1問 正解済み' })).toBeVisible()
})

test('成るかどうかを選んで正解する', async ({ page }) => {
  await openTsume(page)
  await page.getByRole('button', { name: '1手詰 第4問' }).click()
  await begin(page)
  await press(page, '３三')
  await press(page, '２二')
  await page
    .getByRole('dialog', { name: '成りますか？' })
    .getByRole('button', { name: '成る', exact: true })
    .click()
  await expect(page.getByRole('status')).toContainText('正解！')
})

test('3 手詰で、相手が応じたあとに続けて指して正解する', async ({ page }) => {
  await openTsume(page)
  await page.getByRole('button', { name: '3手詰 第1問' }).click()
  await begin(page)
  await press(page, '２二')
  await press(page, '２一')
  await expect(cell(page, '２一')).toHaveAccessibleName('２一 後手の玉')
  await page.getByRole('button', { name: '銀 1枚' }).click()
  await press(page, '１二')
  await expect(page.getByRole('status')).toContainText('正解！ 相手の玉が詰みました。')
})

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`相手の駒が元のマスから行き先まで動く（動きの設定: ${reducedMotion}）`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    await openTsume(page)
    await page.getByRole('button', { name: '3手詰 第1問' }).click()
    await begin(page)
    await press(page, '２二')
    const target = await cell(page, '２一').boundingBox()
    const king = await cell(page, '１一').getByRole('img').boundingBox()
    await press(page, '２一')

    const sliding = page.locator('.piece[data-sliding]')
    const animations = await sliding.evaluate((el) => {
      const all = el.getAnimations()
      // 動き終わりの位置で止めて、行き先に重なるかを見る
      for (const animation of all) {
        animation.pause()
        animation.currentTime = 700
      }
      const { x, y } = el.getBoundingClientRect()
      return { count: all.length, x, y }
    })
    if (reducedMotion === 'reduce') {
      expect(animations.count).toBe(0)
    } else {
      expect(animations.count).toBe(1)
      // 隣のマスの、同じ位置に来る
      const source = await cell(page, '１一').boundingBox()
      expect(animations.x - target!.x).toBeCloseTo(king!.x - source!.x, 0)
      expect(animations.y - target!.y).toBeCloseTo(king!.y - source!.y, 0)
    }
    await expect(cell(page, '２一')).toHaveAccessibleName('２一 後手の玉')
    await expect(sliding).toHaveCount(0)
  })
}

test('対局中に切り替えると打ち切り、対局に戻ると対局前になる', async ({ page }) => {
  await openFresh(page)
  await startGame(page)
  await cell(page, '７七').click()
  await cell(page, '７六').click()
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await begin(page)
  await expect(cell(page, '２三')).toHaveAccessibleName('２三 先手の歩')
  await page.getByRole('button', { name: '対局', exact: true }).click()
  await expect(cell(page, '７七')).toHaveAccessibleName('７七 先手の歩')
  await expect(page.getByRole('button', { name: '対局を始める' })).toBeVisible()
})

test('手数と難易度で問題を絞り込む', async ({ page }) => {
  await openTsume(page)
  const numbers = page.getByRole('button', { name: /手詰 第\d問/ })
  await expect(numbers).toHaveCount(10)
  await page.getByRole('combobox', { name: '難易度' }).selectOption({ label: '★2 易しい' })
  await expect(numbers).toHaveCount(3)
  await page.getByRole('combobox', { name: '手数' }).selectOption({ label: '3手詰' })
  await expect(numbers).toHaveCount(1)
})

test('始めてから詰むまでの時間を計り、最短の時間を開き直しても残す', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T09:00:00+09:00') })
  await openFresh(page)
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.clock.pauseAt(new Date('2026-01-01T10:00:00+09:00'))
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await begin(page)
  await page.clock.runFor(12_400)
  await expect(page.getByRole('timer')).toHaveText('0:12')
  await page.getByRole('button', { name: '金 1枚' }).click()
  await press(page, '２二')
  await expect(page.getByRole('timer')).toHaveText('0:12.4')
  await page.clock.runFor(5000)
  await expect(page.getByRole('timer')).toHaveText('0:12.4')

  await page.reload()
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('0:12.4')
})

for (const { width, height, fits } of [
  { width: 1440, height: 900, fits: true },
  { width: 1280, height: 720, fits: true },
  { width: 390, height: 844, fits: false }
]) {
  test(`${width}x${height}: 切り替えても盤が動かず、画面からはみ出さない`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openFresh(page)
    await page.getByRole('button', { name: 'キャンセル' }).click()
    const board = page.getByRole('grid', { name: '将棋盤' })
    const before = await board.boundingBox()
    await page.getByRole('button', { name: '詰将棋', exact: true }).click()
    await begin(page)
    // 広い画面では、対局と同じ場所・同じ大きさの盤を使う
    if (fits) expect(await board.boundingBox()).toEqual(before)

    const number = page.getByRole('button', { name: '3手詰 第5問' })
    const top = await number.evaluate((el) => el.getBoundingClientRect().top + scrollY)
    await page.getByRole('button', { name: '金 1枚' }).click()
    await press(page, '２二')
    await expect(page.getByRole('button', { name: '次の問題' })).toBeVisible()
    expect(await number.evaluate((el) => el.getBoundingClientRect().top + scrollY)).toBe(top)

    const over = await page.evaluate(() => {
      const root = document.documentElement
      const panel = document.querySelector('.record-panel__body')!
      return {
        x: root.scrollWidth - root.clientWidth,
        y: root.scrollHeight - root.clientHeight,
        panel: panel.scrollHeight - panel.clientHeight
      }
    })
    expect(over.x).toBeLessThanOrEqual(0)
    if (fits) expect(over).toEqual({ x: 0, y: 0, panel: 0 })
  })
}

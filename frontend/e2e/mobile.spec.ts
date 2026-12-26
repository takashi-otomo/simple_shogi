/** スマートフォンの画面（#213）。対局の画面を、動かさずに操作できることを確かめる */
import { expect, test, type Page } from '@playwright/test'
import { cell, move, openFresh, startGame } from './helpers'

const VIEWPORTS = [
  { width: 390, height: 664 },
  { width: 360, height: 640 },
  { width: 844, height: 390 }
]

/** 帯・持ち駒・盤の 81 マスが画面の中にあり、ページが縦にも横にも動かないこと */
async function expectOneScreen(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const root = document.documentElement
    const parts = document.querySelectorAll(
      '.app__game .player-plate, .app__game .komadai__piece, .app__game .board-cell, .app__game .turn-indicator, .board__files span, .board__ranks span, .app-header button, .watch-controls button, .watch-controls select'
    )
    const count = (selector: string) => document.querySelectorAll(selector).length
    return {
      scroll: [
        root.scrollWidth - root.clientWidth,
        root.scrollHeight - root.clientHeight,
        scrollX,
        scrollY
      ],
      cells: count('.app__game .board-cell'),
      held: count('.app__game .komadai__piece'),
      plates: count('.app__game .player-plate'),
      outside: [...parts]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width === 0 ||
            r.left < -0.5 ||
            r.top < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.bottom > innerHeight + 0.5
          )
        })
        .map((el) => el.getAttribute('aria-label') ?? el.textContent)
    }
  })
  expect(result).toEqual({ scroll: [0, 0, 0, 0], cells: 81, held: 14, plates: 2, outside: [] })
}

/** 盤のマスを除く、押すものの高さが 44 以上であること */
async function expectTallTargets(page: Page, scope = 'body'): Promise<void> {
  const low = await page.locator(scope).evaluate((root) =>
    [...root.querySelectorAll('button, select, input[type="text"], input[type="radio"] + span')]
      .filter((el) => !el.matches('.board-cell') && el.getClientRects().length > 0)
      .filter((el) => el.getBoundingClientRect().height < 43.5)
      .map((el) => `${el.getAttribute('aria-label') ?? el.textContent}`)
  )
  expect(low).toEqual([])
}

/** 持ち駒・時間の文字が、帯からはみ出して切れていないこと */
async function expectPlateTextVisible(page: Page): Promise<void> {
  const clipped = await page.evaluate(() =>
    [...document.querySelectorAll('.app__game .player-plate')].flatMap((plate) => {
      const outer = plate.getBoundingClientRect()
      return [...plate.querySelectorAll('.player-plate__main > *, .player-plate__badge')]
        .filter((el) => {
          const r = el.getBoundingClientRect()
          return (
            r.width > 1 &&
            (r.left < outer.left - 1 || r.right > outer.right + 1 || r.bottom > outer.bottom + 2)
          )
        })
        .map((el) => el.textContent)
    })
  )
  expect(clipped).toEqual([])
}

const startDialog = (page: Page) => page.getByRole('dialog', { name: '対局を始めますか？' })

const openMenu = async (page: Page) => {
  await page.getByRole('banner').getByRole('button', { name: 'メニュー' }).click()
  return page.getByRole('dialog', { name: 'メニュー' })
}

for (const viewport of VIEWPORTS) {
  test.describe(`${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('人どうしの対局中に、盤と両方の帯が 1 画面に収まる', async ({ page }) => {
      await openFresh(page)
      await startGame(page)
      await move(page, '７七', '７六')
      await expectOneScreen(page)
      await expectTallTargets(page)
    })

    test('両方が持ち駒を持つ局面でも収まる', async ({ page }) => {
      await page.goto('/?scenario=drop')
      await expectOneScreen(page)
      await expectTallTargets(page)
    })

    test('持ち時間・秒読み・考慮時間がある対局でも収まり、時間が切れない', async ({ page }) => {
      await page.goto('/?scenario=timed')
      await expectOneScreen(page)
      await expectPlateTextVisible(page)
    })

    for (const { title, consideration, waitMs, shown } of [
      { title: '考慮時間に入っても', consideration: '10', waitMs: 41_000, shown: /あと \d+回/ },
      { title: '残りの警告が出ても', consideration: '0', waitMs: 21_000, shown: '残り10秒以下' }
    ]) {
      test(`長い名前は省略し、${title}収まる`, async ({ page }) => {
        await page.clock.install({ time: new Date('2026-01-01T09:00:00+09:00') })
        await openFresh(page)
        const dialog = startDialog(page)
        await dialog.getByLabel('先手の名前').fill('とても長い名前の対局者です')
        await dialog.getByLabel('後手の名前').fill('もうひとりの長い名前の対局者')
        await dialog.getByLabel('秒読み').selectOption('30')
        await dialog.getByLabel('考慮時間').selectOption(consideration)
        await startGame(page)
        await page.clock.runFor(waitMs)
        await expect(page.locator('.app__game').getByText(shown).first()).toBeVisible()
        await expectOneScreen(page)
        await expectPlateTextVisible(page)
        // 名前は、時間に押されても読める幅を残す
        const widths = await page
          .locator('.app__game .player-plate__label')
          .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width))
        expect(Math.min(...widths)).toBeGreaterThanOrEqual(36)
        if (process.env.SHOTS) {
          const name = `${process.env.SHOTS}/long-${viewport.width}-${consideration}.png`
          await page.screenshot({ path: name })
        }
      })
    }

    test('CPU との対局でも収まる', async ({ page }) => {
      await openFresh(page)
      await startDialog(page).getByRole('radio', { name: 'CPU', exact: true }).check()
      await startGame(page)
      await expectOneScreen(page)
      await expectTallTargets(page)
    })

    test('観戦でも、観戦の操作まで収まる', async ({ page }) => {
      await openFresh(page)
      await startDialog(page).getByRole('radio', { name: 'CPU どうし（観戦）' }).check()
      await startDialog(page).getByRole('button', { name: '対局を始める' }).click()
      await page.getByRole('button', { name: '一時停止' }).click()
      await expect(page.getByRole('button', { name: '1手進める' })).toBeVisible()
      await expect(page.getByRole('button', { name: '観戦を終える' })).toBeVisible()
      await expect(page.getByRole('button', { name: '待った' })).toHaveCount(0)
      await expectOneScreen(page)
      await expectTallTargets(page)
    })

    test('対局前は「対局を始める」だけ、終局後は「新しい対局を始める」だけを出す', async ({
      page
    }) => {
      await openFresh(page)
      await startDialog(page).getByRole('button', { name: 'キャンセル' }).click()
      const actions = page.getByRole('group', { name: '対局の操作' }).getByRole('button')
      await expect(actions).toHaveText(['対局を始める'])
      await expectOneScreen(page)
      await page.goto('/?scenario=checkmate')
      await page.getByRole('button', { name: '盤面を見る' }).click()
      await expect(actions).toHaveText(['新しい対局を始める'])
      await expectOneScreen(page)
    })

    test('開始のダイアログは、どの相手でも「対局を始める」が見える', async ({ page }) => {
      await openFresh(page)
      const dialog = startDialog(page)
      const check = async () => {
        await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeInViewport({
          ratio: 1
        })
        await expect(dialog.getByRole('button', { name: 'キャンセル' })).toBeInViewport({
          ratio: 1
        })
        const over = await dialog.evaluate((el) => [
          el.scrollHeight - el.clientHeight,
          el.scrollWidth - el.clientWidth
        ])
        expect(over).toEqual([0, 0])
        await expectTallTargets(page, '.game-start-dialog')
      }
      for (const name of ['人', 'CPU', 'CPU どうし（観戦）']) {
        await dialog.getByRole('radio', { name, exact: true }).check()
        await check()
      }
      // 駒落ちと持ち時間を足した、いちばん長い設定
      await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
      await dialog.getByLabel('手合割').selectOption({ index: 1 })
      await dialog.getByLabel('秒読み').selectOption({ index: 2 })
      await dialog.getByLabel('考慮時間').selectOption({ index: 1 })
      await check()
      // 最後の欄まで、動かして届く
      await dialog.getByLabel('計り方').scrollIntoViewIfNeeded()
      await expect(dialog.getByLabel('計り方')).toBeInViewport({ ratio: 1 })
    })

    test('メニューから、棋譜・対局履歴・切り替えが使える', async ({ page }) => {
      await page.goto('/?scenario=history')
      await expect(page.getByRole('region', { name: '棋譜' })).toHaveCount(0)

      let menu = await openMenu(page)
      await expectTallTargets(page, '.app-menu')
      const attacks = menu.getByRole('button', { name: '利き' })
      await attacks.click()
      await expect(attacks).toHaveAttribute('aria-pressed', 'true')
      await expect(attacks).toContainText('あり')
      await expect(menu).toBeVisible()
      await expectOneScreenBehind(page)
      await menu.getByRole('button', { name: '閉じる' }).click()

      menu = await openMenu(page)
      await menu.getByRole('button', { name: '棋譜' }).click()
      const kifu = page.getByRole('dialog', { name: '棋譜' })
      await expect(kifu.getByRole('button', { name: '棋譜をコピー' })).toBeVisible()
      await expectTallTargets(page, '.record-dialog')
      await page.keyboard.press('Escape')
      await expect(kifu).toBeHidden()

      menu = await openMenu(page)
      await menu.getByRole('button', { name: '対局履歴' }).click()
      const history = page.getByRole('dialog', { name: '対局履歴' })
      await expect(history.getByRole('group', { name: '勝敗' })).toBeVisible()
      await expect(history.getByRole('button', { name: '達成を見る' })).toBeVisible()
      await expectTallTargets(page, '.record-dialog')
      // 削除の確認は、Esc で確認だけを閉じる
      await history
        .getByRole('button', { name: /の対局を削除$/ })
        .first()
        .click()
      await page.keyboard.press('Escape')
      await expect(history).toBeVisible()
      await history.locator('.history-panel__replay').first().click()
      await expect(page.getByRole('dialog', { name: '対局の再生' })).toBeVisible()
      await page
        .getByRole('dialog', { name: '対局の再生' })
        .getByRole('button', { name: '閉じる' })
        .click()
      await history.getByRole('button', { name: '閉じる' }).click()
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })

    test('詰将棋では、メニューに使える項目だけを出す', async ({ page }) => {
      await openFresh(page)
      await startDialog(page).getByRole('button', { name: 'キャンセル' }).click()
      await page.getByRole('button', { name: '詰将棋', exact: true }).click()
      await page.getByRole('button', { name: '始める', exact: true }).click()
      await expect(cell(page, '２二')).toBeVisible()
      const menu = await openMenu(page)
      await expect(menu.getByRole('button')).toHaveText([
        '利きなし',
        '動きあり',
        '音あり',
        '遊び方',
        '閉じる'
      ])
      // 後ろを押すと閉じる
      await page.mouse.click(5, 5)
      await expect(menu).toBeHidden()
    })
  })
}

/** メニューが出ていても、後ろのページは動いていないこと */
async function expectOneScreenBehind(page: Page): Promise<void> {
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0])
}

test('横向きでは、手前が後手でも、手前の側の帯が右の列に出る', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 })
  await openFresh(page)
  await startDialog(page).getByRole('radio', { name: 'CPU', exact: true }).check()
  await startDialog(page).getByLabel('あなたの手番').selectOption('gote')
  await startGame(page)
  const board = (await page.locator('.board__grid').boundingBox())!
  const bands = page.locator('.app__game .player-band')
  expect((await bands.first().boundingBox())!.x).toBeLessThan(board.x)
  await expect(bands.last()).toHaveClass(/player-band--gote/)
  expect((await bands.last().boundingBox())!.x).toBeGreaterThan(board.x + board.width)
  await expectOneScreen(page)
})

test('画面を回しても、対局と開いているダイアログが残る', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await openFresh(page)
  await startGame(page)
  await move(page, '７七', '７六')
  const menu = await openMenu(page)
  await menu.getByRole('button', { name: '棋譜' }).click()
  await page.setViewportSize({ width: 844, height: 390 })
  const kifu = page.getByRole('dialog', { name: '棋譜' })
  await expect(kifu).toContainText('７六歩')
  await kifu.getByRole('button', { name: '閉じる' }).click()
  await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
  await expectOneScreen(page)
})

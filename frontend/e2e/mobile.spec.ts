/** スマートフォンの画面（#213）。対局の画面を、動かさずに操作できることを確かめる */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { KOMOREBI_MEMBERS } from '../src/domain/cpu/stories/komorebi'
import { parseMoveCode } from '../src/domain/shogi/moveCode'
import { handPieceChar } from '../src/domain/shogi/pieces'
import { squareName } from '../src/domain/shogi/square'
import { TSUME_PROBLEMS } from '../src/domain/tsume/problems'
import { cell, modePicker, move, openFresh, pickMode, startGame } from './helpers'

// 位置と大きさを測るので、出てくる途中の動きを止める（動きは motion.spec.ts で確かめる）
test.use({ contextOptions: { reducedMotion: 'reduce' } })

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

/** 要素の四辺が、はみ出しを切り取る親（overflow）に切られていないこと */
async function expectNotClipped(target: Locator): Promise<void> {
  const clippedBy = await target.evaluate((el) => {
    const inner = el.getBoundingClientRect()
    const parents: string[] = []
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (getComputedStyle(parent).overflow === 'visible') continue
      const outer = parent.getBoundingClientRect()
      const inside =
        inner.top >= outer.top &&
        inner.right <= outer.right &&
        inner.bottom <= outer.bottom &&
        inner.left >= outer.left
      if (!inside) parents.push(parent.className)
    }
    return parents
  })
  expect(clippedBy).toEqual([])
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

/** ストーリーの全員に勝ったことにして、開き直す */
async function winAll(page: Page) {
  await page.evaluate(
    (ids) => localStorage.setItem('shogi_story_progress_v1', JSON.stringify({ komorebi: ids })),
    KOMOREBI_MEMBERS.map(({ id }) => id)
  )
  await page.reload()
}

const expectNoScroll = async (dialog: Locator) =>
  expect(
    await dialog.evaluate((el) => [
      el.scrollHeight - el.clientHeight,
      el.scrollWidth - el.clientWidth
    ])
  ).toEqual([0, 0])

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

    test('選んだ持ち駒が少し上がっても、枠が切れない', async ({ page }) => {
      await page.goto('/?scenario=drop')
      const chosen = page.locator('.komadai__piece[aria-pressed="true"]')
      await expect(chosen).toHaveCount(1)
      await expect(chosen).toHaveCSS('translate', '0px -2px')
      await expectNotClipped(chosen)
      await expectOneScreen(page)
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
        const dialog = await pickMode(page, '対人戦')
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
      await pickMode(page, 'ストーリー')
      await startGame(page)
      await expectOneScreen(page)
      await expectTallTargets(page)
    })

    test('観戦でも、観戦の操作まで収まる', async ({ page }) => {
      await openFresh(page)
      await winAll(page)
      await (await pickMode(page, '観戦')).getByRole('button', { name: '観戦を始める' }).click()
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
      await modePicker(page).getByRole('button', { name: '閉じる', exact: true }).click()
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
      await winAll(page)
      const check = async (dialog: Locator) => {
        for (const name of [/を始める$/, '戻る']) {
          await expect(dialog.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
        }
        await expectNoScroll(dialog)
        await expectTallTargets(page, '.game-start-dialog')
      }
      for (const mode of ['対人戦', '観戦', 'ストーリー'] as const) {
        const dialog = await pickMode(page, mode)
        await check(dialog)
        if (mode !== 'ストーリー') await dialog.getByRole('button', { name: '戻る' }).click()
      }
      // 相手の一覧も、見出しと「戻る」が画面に収まる
      await page.getByRole('button', { name: '相手を変える' }).click()
      const picker = page.getByRole('dialog', { name: '相手を選ぶ' })
      await expect(picker.getByRole('button', { name: '戻る' })).toBeInViewport({ ratio: 1 })
      await expectTallTargets(page, '.character-picker')
      await picker.getByRole('button', { name: /フウタ/ }).click()
      await page.getByRole('button', { name: '戻る' }).click()
      // 対 CPU 戦に、駒落ちと持ち時間を足した、いちばん長い設定
      const dialog = await pickMode(page, '対 CPU 戦')
      await dialog.getByLabel('手合割').selectOption({ index: 1 })
      await dialog.getByLabel('秒読み').selectOption({ index: 2 })
      await dialog.getByLabel('考慮時間').selectOption({ index: 1 })
      await check(dialog)
      // 最後の欄まで、動かして届く
      await dialog.getByLabel('計り方').scrollIntoViewIfNeeded()
      // 端数の分だけ欠けて数えられることがある
      await expect(dialog.getByLabel('計り方')).toBeInViewport({ ratio: 0.98 })
    })

    test('遊び方を選ぶ画面は、5 つのボタンも「閉じる」も、動かさずに押せる', async ({ page }) => {
      await openFresh(page)
      const buttons = modePicker(page).getByRole('button')
      await expect(buttons).toHaveCount(6)
      for (const button of await buttons.all()) await expect(button).toBeInViewport({ ratio: 1 })
      await expectNoScroll(modePicker(page))
      await expectTallTargets(page, '.mode-picker')
    })

    test('メニューから、棋譜・対局履歴・切り替えが使える', async ({ page }) => {
      await page.goto('/?scenario=history')
      await expect(page.getByRole('region', { name: '棋譜' })).toHaveCount(0)

      let menu = await openMenu(page)
      await expectTallTargets(page, '.app-menu')
      await expect(menu.getByRole('link', { name: /^公式 / })).toHaveCount(2)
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
      await pickMode(page, '詰将棋')
      await page.getByRole('button', { name: '始める', exact: true }).click()
      await expect(cell(page, '２二')).toBeVisible()
      const menu = await openMenu(page)
      // 「全画面」は、対応しているブラウザだけに出る（#479）
      const fullscreen = await page.evaluate(() => document.fullscreenEnabled)
      await expect(menu.getByRole('button')).toHaveText([
        '利き なし',
        '動き あり',
        '音 あり',
        ...(fullscreen ? ['全画面 なし'] : []),
        '遊び方',
        '通知',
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
  await (await pickMode(page, 'ストーリー')).getByLabel('あなたの手番').selectOption('gote')
  await startGame(page)
  const board = (await page.locator('.board__grid').boundingBox())!
  const bands = page.locator('.app__game .player-band')
  expect((await bands.first().boundingBox())!.x).toBeLessThan(board.x)
  await expect(bands.last()).toHaveClass(/player-band--gote/)
  expect((await bands.last().boundingBox())!.x).toBeGreaterThan(board.x + board.width)
  await expectOneScreen(page)
})

test('横向きの開始のダイアログは、設定に高さの 8 割を使い、ボタンも見える', async ({ page }) => {
  // iPhone の Safari で、上下のバーが出ているときの大きさ
  await page.setViewportSize({ width: 750, height: 342 })
  await openFresh(page)
  const dialog = await pickMode(page, 'ストーリー')
  await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('button', { name: '戻る' })).toBeInViewport({ ratio: 1 })
  const body = await dialog.locator('.game-start-dialog__body').boundingBox()
  expect(body!.height).toBeGreaterThan(342 * 0.8)

  await dialog.getByRole('button', { name: '相手を変える' }).click()
  const picker = page.getByRole('dialog', { name: '相手を選ぶ' })
  await expect(picker.getByRole('button', { name: '戻る' })).toBeInViewport({ ratio: 1 })
  const list = await picker.locator('.character-picker__scroll').boundingBox()
  expect(list!.height).toBeGreaterThan(342 * 0.8)
})

test('「次の相手」の印が、相手の顔に重ならない', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await openFresh(page)
  const dialog = await pickMode(page, 'ストーリー')
  await dialog.getByRole('button', { name: '相手を変える' }).click()
  const card = page.locator('.character-card', { has: page.locator('.character-card__mark--next') })
  const mark = await card.locator('.character-card__mark--next').boundingBox()
  const face = await card.locator('.cpu-avatar').boundingBox()
  // 顔は、絵の上の 7 割に収まっている
  expect(mark!.y).toBeGreaterThan(face!.y + face!.height * 0.7)
  const name = await card.locator('strong').boundingBox()
  expect(mark!.y + mark!.height).toBeLessThanOrEqual(name!.y + 3)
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

/** 詰将棋の画面の部品がすべて画面の中にあり、ページが動かないこと */
async function expectTsumeOneScreen(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const root = document.documentElement
    const parts = document.querySelectorAll(
      '.app__game .player-band, .app__game .komadai__piece, .app__game .board-cell, .app__game .turn-indicator > span, .tsume-info > *, .tsume-actions button, .tsume-actions p, .app-header button, .player-band--sente [role="timer"], .tsume__hints'
    )
    return {
      scroll: [
        root.scrollWidth - root.clientWidth,
        root.scrollHeight - root.clientHeight,
        scrollX,
        scrollY
      ],
      cells: document.querySelectorAll('.app__game .board-cell').length,
      held: document.querySelectorAll('.app__game .komadai__piece').length,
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
  expect(result).toEqual({ scroll: [0, 0, 0, 0], cells: 81, held: 7, outside: [] })
}

/** 開いているダイアログの下の操作が、動かさずに全部見え、44 以上で押せること */
async function expectDialogActions(page: Page, name: string): Promise<void> {
  const dialog = page.getByRole('dialog', { name })
  await expect(dialog).toBeVisible()
  const buttons = dialog.locator('> .dialog__actions button')
  expect(await buttons.count()).toBeGreaterThan(0)
  for (const button of await buttons.all()) {
    await expect(button).toBeInViewport({ ratio: 1 })
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
  }
}

const boardBox = (page: Page) => page.locator('.app__game .board__grid').boundingBox()

async function openTsume(page: Page) {
  await openFresh(page)
  await pickMode(page, '詰将棋')
  await page.getByRole('button', { name: '始める', exact: true }).click()
}

async function openProblem(page: Page, moves: number, number: number) {
  await page.getByRole('button', { name: '一覧から選ぶ' }).click()
  await page.getByRole('button', { name: new RegExp(`^${moves}手詰 \\d+問中`) }).click()
  await page.getByRole('button', { name: new RegExp(`^${moves}手詰 第${number}問`) }).click()
  await page.getByRole('button', { name: '始める', exact: true }).click()
}

/** 正解の手順を指す。途中の局面ごとに check を呼ぶ */
async function solve(page: Page, id: string, check: () => Promise<void>) {
  const { solution } = TSUME_PROBLEMS.find((problem) => problem.id === id)!
  for (let i = 0; i < solution.length; i += 2) {
    const next = parseMoveCode(solution[i])
    if (next.kind === 'drop') {
      const name = new RegExp(`^${handPieceChar(next.pieceType)} \\d枚`)
      await page.getByRole('button', { name }).click()
    } else {
      await cell(page, squareName(next.from)).click()
    }
    await cell(page, squareName(next.to)).click()
    if (next.kind === 'move' && next.promote !== undefined) {
      await page
        .getByRole('dialog', { name: '成りますか？' })
        .getByRole('button', { name: next.promote ? '成る' : '成らない', exact: true })
        .click()
    }
    if (i + 1 < solution.length) {
      await expect(page.locator('.app__status').getByRole('status')).toContainText('相手は')
      await check()
    }
  }
}

for (const viewport of VIEWPORTS) {
  test.describe(`詰将棋とダイアログ ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('詰将棋は、不正解・やり直し・ヒント・利き・正解まで 1 画面に収まる', async ({ page }) => {
      await openTsume(page)
      await expectTsumeOneScreen(page)
      await expectTallTargets(page)
      const before = await boardBox(page)
      const unchanged = async () => {
        await expectTsumeOneScreen(page)
        expect(await boardBox(page)).toEqual(before)
      }
      const status = page.locator('.app__status').getByRole('status')
      const gold = page.getByRole('button', { name: '金 1枚' })

      await gold.click()
      await cell(page, '３二').click()
      await expect(status).toContainText('詰みません')
      await unchanged()
      await page.getByRole('button', { name: 'もう一度' }).click()

      await page.getByRole('button', { name: 'ヒントを見る' }).click()
      await unchanged()
      await page.getByRole('button', { name: '行き先も見る' }).click()
      await unchanged()

      const menu = await openMenu(page)
      await menu.getByRole('button', { name: '利き' }).click()
      await menu.getByRole('button', { name: '閉じる' }).click()
      await unchanged()

      await gold.click()
      await cell(page, '２二').click()
      await expect(status).toContainText('正解！')
      await unchanged()
      await expectTallTargets(page)
      await page.getByRole('button', { name: '次の問題' }).click()
      await expectDialogActions(page, '1手詰 第2問')
      await page.getByRole('button', { name: 'キャンセル' }).click()
      await expect(page.getByRole('button', { name: '始める', exact: true })).toBeVisible()
      await expectTsumeOneScreen(page)
      await page.getByRole('button', { name: '前の問題' }).click()
      await expectDialogActions(page, '1手詰 第1問')
    })

    test('13 手詰の長い文と、最後の問題の正解も収まる', async ({ page }) => {
      await openTsume(page)
      await openProblem(page, 13, 30)
      const before = await boardBox(page)
      const check = async () => {
        await expectTsumeOneScreen(page)
        expect(await boardBox(page)).toEqual(before)
      }
      await check()
      for (let i = 0; i < 2; i += 1) {
        await page.getByRole('button', { name: /^(ヒントを見る|行き先も見る)$/ }).click()
        await check()
      }
      await solve(page, TSUME_PROBLEMS.at(-1)!.id, check)
      await expect(page.locator('.app__status')).toContainText('正解！')
      await expect(page.getByText('これが最後の問題です。')).toBeVisible()
      await check()
    })

    test('問題の一覧は、「閉じる」が見えたまま中だけが動く', async ({ page }) => {
      await openTsume(page)
      await page.getByRole('button', { name: '一覧から選ぶ' }).click()
      await expectDialogActions(page, '問題を選ぶ')
      await expectTallTargets(page, '.tsume-list')
      await page.getByRole('combobox', { name: '難易度' }).selectOption({ index: 2 })
      await expectDialogActions(page, '問題を選ぶ')
      const last = page.locator('.tsume-list__number').last()
      await last.scrollIntoViewIfNeeded()
      await expect(last).toBeInViewport({ ratio: 0.98 })
      await expectDialogActions(page, '問題を選ぶ')
      expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0])
    })

    test('結果・成り・確認・達成・遊び方の操作が、いつも見える', async ({ page }) => {
      await page.goto('/?scenario=checkmate')
      const result = page.getByRole('dialog')
      await expect(result).toBeVisible()
      const name = (await result.locator('h2').textContent())!
      await expectDialogActions(page, name)
      // 結果のボタンは、縦に 3 つ並ぶ
      const tops = await result
        .locator('.dialog__actions button')
        .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
      expect(new Set(tops).size).toBe(3)

      await page.goto('/?scenario=promotion')
      await expectDialogActions(page, '成りますか？')

      await page.goto('/?scenario=playing')
      await page.getByRole('button', { name: '投了' }).click()
      await expectDialogActions(page, '先手が投了しますか？')

      await page.goto('/?scenario=history')
      let menu = await openMenu(page)
      await menu.getByRole('button', { name: '対局履歴' }).click()
      await page.getByRole('button', { name: '達成を見る' }).click()
      await expectDialogActions(page, '達成')
      const lastRow = page.locator('.achievements-list li').last()
      await lastRow.scrollIntoViewIfNeeded()
      await expectDialogActions(page, '達成')

      await page.goto('/?scenario=playing')
      menu = await openMenu(page)
      await menu.getByRole('button', { name: '遊び方' }).click()
      await expectDialogActions(page, '遊び方')
      // 目次が長くても、本文を読める高さを残す
      const body = (await page.locator('.guide__body').boundingBox())!
      expect(body.height).toBeGreaterThanOrEqual(viewport.height * 0.3)
    })

    test('再生は、盤と前後の移動が、動かさずに同時に見える', async ({ page }) => {
      await page.goto('/?scenario=checkmate')
      await page.getByRole('button', { name: 'この一手を見る' }).click()
      const dialog = page.getByRole('dialog', { name: '対局の再生' })
      await expectDialogActions(page, '対局の再生')
      const names = ['最初へ', '1手戻る', '1手進む', '最後へ']
      const together = async () => {
        await expect(dialog.locator('.board__grid')).toBeInViewport({ ratio: 1 })
        for (const name of names) {
          const button = dialog.getByRole('button', { name, exact: true })
          await expect(button).toBeInViewport({ ratio: 1 })
          expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
        }
      }
      await expect(dialog.locator('.situation__key')).toBeVisible()
      await together()
      for (const name of ['最初へ', '1手進む', '最後へ', '1手戻る']) {
        await dialog.getByRole('button', { name, exact: true }).click()
        await together()
      }
      // 棋譜と形勢は、下へ動かして見る
      const row = dialog.locator('.replay-dialog__kifu-row').last()
      await row.scrollIntoViewIfNeeded()
      await expect(row).toBeInViewport({ ratio: 1 })
      expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(43.5)
      await expectDialogActions(page, '対局の再生')
    })
  })
}

test('ホーム画面に追加するための設定と、アイコンがそろっている', async ({ page }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await page.request.get(href!)).json()
  expect(manifest).toMatchObject({ name: 'シンプル将棋', display: 'standalone', start_url: '/' })
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  const icons = [...manifest.icons, { src: apple!, sizes: '180x180' }]
  for (const { src, sizes } of icons as { src: string; sizes: string }[]) {
    const actual = await page.evaluate(async (url) => {
      const image = new Image()
      image.src = url
      await image.decode()
      return `${image.naturalWidth}x${image.naturalHeight}`
    }, src)
    expect(actual, src).toBe(sizes)
  }
})

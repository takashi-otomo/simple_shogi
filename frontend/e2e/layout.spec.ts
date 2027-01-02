/**
 * 表示・レイアウトと、エラー・通信・キーボード操作・アクセシビリティの E2E テスト。
 */
import { expect, test, type Page } from '@playwright/test'
import { cell, drop, hand, kifu, move, startGame } from './helpers'

// 位置と大きさを測るので、出てくる途中の動きを止める（動きは motion.spec.ts で確かめる）
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 }
]

/** 横スクロール、盤のマス、駒のはみ出しをまとめて確かめる */
async function expectNoOverflow(page: Page): Promise<void> {
  const result = await page.evaluate(() => {
    const root = document.documentElement
    const EPSILON = 0.5
    const inside = (inner: DOMRect, outer: DOMRect) =>
      inner.left >= outer.left - EPSILON &&
      inner.right <= outer.right + EPSILON &&
      inner.top >= outer.top - EPSILON &&
      inner.bottom <= outer.bottom + EPSILON
    const grid = document.querySelector('.board__grid')!.getBoundingClientRect()
    const cells = [...document.querySelectorAll('.board__grid .board-cell')]
    return {
      scrollOverflow: Math.max(0, root.scrollWidth - root.clientWidth),
      cells: cells.length,
      cellsOutside: cells
        .filter((c) => {
          const rect = c.getBoundingClientRect()
          return !inside(rect, grid) || rect.left < 0 || rect.right > root.clientWidth
        })
        .map((c) => c.getAttribute('aria-label')),
      piecesOutside: cells
        .filter((c) => {
          const piece = c.querySelector('.piece')
          return piece && !inside(piece.getBoundingClientRect(), c.getBoundingClientRect())
        })
        .map((c) => c.getAttribute('aria-label'))
    }
  })
  expect(result).toEqual({ scrollOverflow: 0, cells: 81, cellsOutside: [], piecesOutside: [] })
}

/** 対局者の欄と駒台の、ページ全体の中での位置と大きさ（画面の揺れを調べる。スクロールの影響は除く） */
async function sideBoxes(page: Page): Promise<number[][]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.player-plate, .komadai')].map((el) => {
      const r = el.getBoundingClientRect()
      return [r.x + window.scrollX, r.y + window.scrollY, r.width, r.height].map((v) =>
        Math.round(v)
      )
    })
  )
}

test.describe('公式アカウントへのリンク', () => {
  for (const [width, named] of [
    [600, false],
    [768, true],
    [1279, true],
    [1280, false],
    [1440, false],
    [1680, true]
  ] as const) {
    test(`幅 ${width}: 終局後の最も混み合うヘッダーでも、ほかの部品と重ならない`, async ({
      page
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/?scenario=checkmate')
      await page.getByRole('button', { name: '盤面を見る' }).click()
      const header = page.getByRole('banner')
      await expect(header.getByRole('link', { name: /^公式 / })).toHaveCount(2)
      await expect(header.getByText('@simple_shogi')).toBeVisible({ visible: named })
      const overlaps = await header.evaluate((el) => {
        // 1 時間を超えた対局
        el.querySelector('.app-header__time-value')!.textContent = '10:00:00'
        const links = el.querySelector('.official-accounts')!.getBoundingClientRect()
        return ['brand', 'mode', 'time', 'group'].filter((name) => {
          const r = el.querySelector(`.app-header__${name}`)!.getBoundingClientRect()
          return (
            r.left < links.right &&
            links.left < r.right &&
            r.top < links.bottom &&
            links.top < r.bottom
          )
        })
      })
      expect(overlaps).toEqual([])
      await expectNoOverflow(page)
    })
  }
})

test.describe('手番が替わっても画面が揺れない', () => {
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1440, height: 900 }
  ]) {
    test(`${viewport.width}×${viewport.height}: 対局者の欄と駒台の位置が変わらない`, async ({
      page
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await startGame(page)
      const senteTurn = await sideBoxes(page)
      expect(senteTurn.length).toBe(4)
      await move(page, '７七', '７六')
      await expect(page.locator('.player-plate[data-active="true"]')).toContainText('後手')
      expect(await sideBoxes(page)).toEqual(senteTurn)
    })
  }
})

test.describe('画面幅ごとの表示', () => {
  for (const viewport of VIEWPORTS) {
    test.describe(`${viewport.width}×${viewport.height}`, () => {
      test.use({ viewport })

      test('対局前（開始ダイアログを閉じた後）にはみ出しがない', async ({ page }) => {
        await page.goto('/')
        await page.getByRole('dialog').getByRole('button', { name: '閉じる', exact: true }).click()
        await expectNoOverflow(page)
      })

      test('対局開始直後にはみ出しがない', async ({ page }) => {
        await page.goto('/')
        await startGame(page)
        await expectNoOverflow(page)
      })

      test('持ち駒と履歴があってもはみ出しがない', async ({ page }) => {
        await page.goto('/?scenario=history')
        await page.goto('/?scenario=drop')
        // 対局中は対局履歴を閉じているので、開いてから確かめる（リデザイン #99）。
        // スマホの幅では「メニュー」から開く（#213）
        if (viewport.width < 600) {
          await page.getByRole('button', { name: 'メニュー' }).click()
          await page.getByRole('button', { name: '対局履歴', exact: true }).click()
        } else {
          await page.getByRole('button', { name: '対局履歴を開く' }).click()
        }
        await expect(page.getByRole('heading', { name: 'これまでの12局' })).toBeVisible()
        await expectNoOverflow(page)
      })

      test('終局後の盤面でもはみ出しがない', async ({ page }) => {
        await page.goto('/?scenario=checkmate')
        await page.getByRole('button', { name: '盤面を見る' }).click()
        await expectNoOverflow(page)
      })

      test('ダイアログと遊び方が画面内に収まる', async ({ page }) => {
        await page.goto('/')
        const fits = async (name: string) => {
          const box = (await page.getByRole('dialog', { name }).boundingBox())!
          expect(box.x).toBeGreaterThanOrEqual(0)
          expect(box.y).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
          expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
        }
        await fits('遊び方を選ぶ')
        await startGame(page)
        if (viewport.width < 600) await page.getByRole('button', { name: 'メニュー' }).click()
        await page.getByRole('button', { name: '通知', exact: viewport.width < 600 }).click()
        await fits('通知')
        await page.getByRole('button', { name: 'リリースノート' }).click()
        await fits('リリースノート')
        await expect(page.getByRole('button', { name: '閉じる' })).toBeInViewport({ ratio: 1 })
        await page.getByRole('button', { name: '閉じる' }).click()
        if (viewport.width < 600) await page.getByRole('button', { name: 'メニュー' }).click()
        await page.getByRole('button', { name: '遊び方' }).click()
        await fits('遊び方')
        await expect(page.getByRole('button', { name: '閉じる' })).toBeInViewport({ ratio: 1 })
        const bodyOverflow = await page
          .locator('.guide__body')
          .evaluate((el) => el.scrollWidth - el.clientWidth)
        expect(bodyOverflow).toBeLessThanOrEqual(0)
      })
    })
  }
})

test.describe('盤の配置', () => {
  for (const width of [1440, 1920]) {
    test(`幅 ${width} で、対局の列と記録の列をまとめたものが画面の中央にある（リデザイン #99）`, async ({
      page
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await startGame(page)
      const offset = await page.evaluate(() => {
        const game = document.querySelector('.app__game')!.getBoundingClientRect()
        const records = document.querySelector('.app__records')!.getBoundingClientRect()
        return (game.left + records.right) / 2 - document.documentElement.clientWidth / 2
      })
      expect(Math.abs(offset)).toBeLessThanOrEqual(2)
    })
  }

  /** 画面の上から順に並ぶはずの部品の位置 */
  async function boxes(page: Page) {
    const parts = [
      page.locator('.player-band--gote .player-plate'),
      page.getByRole('region', { name: '後手の持ち駒' }),
      page.locator('.board'),
      // 帯の中は、先手も「名前・時計」の下に「持ち駒」（1 列のとき。リデザイン #99）
      page.locator('.player-band--sente .player-plate'),
      page.getByRole('region', { name: '先手の持ち駒' }),
      page.getByRole('region', { name: '棋譜' }),
      page.getByRole('region', { name: '対局履歴' })
    ]
    return Promise.all(parts.map(async (part) => (await part.boundingBox())!))
  }

  test('1100px 未満では 1 列に並ぶ', async ({ page }) => {
    await page.setViewportSize({ width: 1099, height: 900 })
    await page.goto('/')
    await startGame(page)
    const list = await boxes(page)
    for (let i = 1; i < list.length; i++) {
      expect(list[i].y).toBeGreaterThanOrEqual(list[i - 1].y + list[i - 1].height)
    }
    await expectNoOverflow(page)
  })

  for (const width of [1100, 1280, 1440]) {
    test(`幅 ${width} では、後手の帯・盤・先手の帯が縦に並び、その右に棋譜と対局履歴が重ならずに並ぶ`, async ({
      page
    }) => {
      await page.setViewportSize({ width, height: 900 })
      await page.goto('/')
      await startGame(page)
      const [gotePlate, goteHand, board, sentePlate, senteHand, record, history] = await boxes(page)
      // 帯は盤の上と下
      expect(gotePlate.y + gotePlate.height).toBeLessThanOrEqual(board.y)
      expect(goteHand.y + goteHand.height).toBeLessThanOrEqual(board.y)
      expect(senteHand.y).toBeGreaterThanOrEqual(board.y + board.height)
      expect(sentePlate.y).toBeGreaterThanOrEqual(board.y + board.height)
      // 記録の列は、対局の列の右
      const gameRight = Math.max(
        ...[gotePlate, goteHand, board, senteHand, sentePlate].map((b) => b.x + b.width)
      )
      for (const right of [record, history]) {
        expect(right.x).toBeGreaterThanOrEqual(gameRight)
      }
      expect(history.y).toBeGreaterThanOrEqual(record.y + record.height)
      await expectNoOverflow(page)
    })
  }
})

test.describe('テーマ', () => {
  test('ダークモードでは背景が暗くなり、文字は明るくなる', async ({ page }) => {
    const brightness = () =>
      page.evaluate(() => {
        const mean = (color: string) => {
          const [r, g, b] = color.match(/[\d.]+/g)!.map(Number)
          return (r + g + b) / 3
        }
        const style = getComputedStyle(document.body)
        return { background: mean(style.backgroundColor), text: mean(style.color) }
      })

    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto('/')
    const light = await brightness()
    expect(light.background).toBeGreaterThan(200)
    expect(light.text).toBeLessThan(60)

    await page.emulateMedia({ colorScheme: 'dark' })
    await expect.poll(async () => (await brightness()).background).toBeLessThan(60)
    expect((await brightness()).text).toBeGreaterThan(200)
  })
})

test.describe('エラーと通信', () => {
  test('ひと通り操作してもエラーと失敗したリクエストがない', async ({ page }) => {
    const errors: string[] = []
    const failed: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text())
    })
    page.on('requestfailed', (request) =>
      failed.push(`${request.url()} ${request.failure()?.errorText}`)
    )
    page.on('response', (response) => {
      if (response.status() >= 400) failed.push(`${response.url()} ${response.status()}`)
    })
    const dialogButton = (name: string) =>
      page.getByRole('dialog').getByRole('button', { name, exact: true })

    await page.goto('/', { waitUntil: 'networkidle' })
    await startGame(page)
    // 成り・持ち駒の打ち込み
    await move(page, '７七', '７六')
    await move(page, '３三', '３四')
    await move(page, '８八', '２二', true)
    await move(page, '３一', '２二')
    await drop(page, 'sente', '角', '５五')

    // 遊び方（画像をすべて読み込む）
    await page.getByRole('button', { name: '遊び方' }).click()
    for (const image of await page.getByRole('dialog').locator('img').all()) {
      await image.scrollIntoViewIfNeeded()
      await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.complete)).toBe(true)
    }
    await dialogButton('閉じる').click()

    // 投了・新しい対局・やり直し
    await page.getByRole('button', { name: '投了', exact: true }).click()
    await dialogButton('対局を続ける').click()
    await page.getByRole('button', { name: '投了', exact: true }).click()
    await dialogButton('投了する').click()
    await dialogButton('盤面を見る').click()
    await page.getByRole('button', { name: '新しい対局を始める' }).click()
    await startGame(page)
    await page.getByRole('button', { name: '初めからやり直す' }).click()
    await dialogButton('やり直す').click()
    await dialogButton('戻る').click()
    await dialogButton('閉じる').click()

    // 履歴の削除
    await page.getByRole('button', { name: /の対局を削除$/ }).click()
    await dialogButton('削除する').click()
    await expect(page.getByText('まだ対局の記録がありません')).toBeVisible()
    await page.waitForLoadState('networkidle')

    expect(errors).toEqual([])
    expect(failed).toEqual([])
  })
})

test.describe('キーボード操作', () => {
  /** 指定した名前の要素にフォーカスが移るまで Tab を押す */
  async function tabTo(page: Page, label: string, key = 'Tab'): Promise<void> {
    for (let i = 0; i < 150; i++) {
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
      if (focused === label) return
      await page.keyboard.press(key)
    }
    throw new Error(`Tab で「${label}」に移動できません`)
  }

  test('Tab と Enter / Space だけで対局を始めて 1 手指せる', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('dialog', { name: '遊び方を選ぶ' })).toBeVisible()
    await expect(page.locator('[data-mode="story"]')).toBeFocused()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Tab')
    await expect(page.locator('[data-mode="human"]')).toBeFocused()
    await page.keyboard.press('Space')
    const dialog = page.getByRole('dialog', { name: '対人戦' })
    await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(dialog).toBeHidden()

    await tabTo(page, '７七 先手の歩')
    await page.keyboard.press('Enter')
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'selected')
    await tabTo(page, '７六', 'Shift+Tab')
    await page.keyboard.press('Space')

    await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
    expect(await kifu(page)).toEqual(['▲７六歩'])
  })

  test('ダイアログ内で Tab を押してもフォーカスが外へ出ない', async ({ page }) => {
    await page.goto('/')
    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab')
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    }
  })
})

test.describe('アクセシビリティ', () => {
  test('盤の 81 マスはボタンで、重複しない名前を持つ', async ({ page }) => {
    await page.goto('/')
    await startGame(page)
    const grid = page.getByRole('grid', { name: '将棋盤' })
    await expect(grid.getByRole('button')).toHaveCount(81)
    const names = await grid
      .getByRole('button')
      .evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''))
    for (const name of names) {
      expect(name).toMatch(/^[１-９][一二三四五六七八九]( (先手|後手)の.+)?$/)
    }
    expect(new Set(names.map((name) => name.split(' ')[0])).size).toBe(81)
  })

  test('持ち駒は名前を持つボタンになる', async ({ page }) => {
    await page.goto('/?scenario=drop')
    await expect(hand(page, 'sente', '角')).toHaveAccessibleName('角 1枚')
  })

  const dialogs: [string, string, string?][] = [
    ['開始', '/', undefined],
    ['成り', '/?scenario=promotion', undefined],
    ['結果', '/?scenario=checkmate', undefined],
    ['投了の確認', '/?scenario=playing', '投了'],
    ['やり直しの確認', '/?scenario=playing', '初めからやり直す'],
    ['遊び方', '/?scenario=playing', '遊び方'],
    ['全削除の確認', '/?scenario=history', '履歴をすべて削除']
  ]

  for (const [title, path, button] of dialogs) {
    test(`${title}ダイアログは role=dialog で名前を持つ`, async ({ page }) => {
      await page.goto(path)
      // 対局中は対局履歴を閉じているので、履歴の操作の前に開く（リデザイン #99）
      if (path.includes('history'))
        await page.getByRole('button', { name: '対局履歴を開く' }).click()
      if (button) await page.getByRole('button', { name: button, exact: true }).click()
      const dialog = page.getByRole('dialog')
      await expect(dialog).toHaveCount(1)
      await expect(dialog).toHaveAttribute('aria-modal', 'true')
      await expect(dialog).toHaveAccessibleName(/\S/)
      expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    })
  }
})

test.describe('最小の画面サイズ 1280×720（リデザイン #99、#102 の決定）', () => {
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 }
  ]) {
    test(`${viewport.width}×${viewport.height} では、対局中もページ全体が縦にも横にもスクロールしない`, async ({
      page
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/')
      await startGame(page)
      await move(page, '７七', '７六')
      const size = await page.evaluate(() => {
        const root = document.documentElement
        return {
          x: Math.max(0, root.scrollWidth - root.clientWidth),
          y: Math.max(0, root.scrollHeight - root.clientHeight)
        }
      })
      expect(size).toEqual({ x: 0, y: 0 })
      // 盤の全マスと、両者の帯・棋譜の欄が画面に収まる
      for (const locator of [
        page.locator('.board__grid'),
        page.locator('.player-band--gote'),
        page.locator('.player-band--sente'),
        page.getByRole('region', { name: '棋譜' })
      ]) {
        const box = (await locator.boundingBox())!
        expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)
      }
    })
  }
})

test.describe('対局履歴を開いたとき（リデザイン #100）', () => {
  for (const [viewport, minRows] of [
    [{ width: 1440, height: 900 }, 3],
    [{ width: 1280, height: 720 }, 2]
  ] as const) {
    test(`${viewport.width}×${viewport.height} では、開け閉めしても盤が動かず、統計を出したまま記録が ${minRows} 行以上見える`, async ({
      page
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/?scenario=history')
      const board = () => page.locator('.board__grid').boundingBox()
      const before = await board()
      await page.getByRole('button', { name: '対局履歴を開く' }).click()
      await expect(page.getByRole('group', { name: '勝敗' })).toBeVisible()
      expect(await board()).toEqual(before)
      const visibleRows = await page.evaluate(() => {
        const list = document.querySelector('.history-panel__list')!.getBoundingClientRect()
        return [...document.querySelectorAll('.history-panel__row')].filter((row) => {
          const r = row.getBoundingClientRect()
          return r.top >= list.top - 1 && r.bottom <= list.bottom + 1
        }).length
      })
      expect(visibleRows).toBeGreaterThanOrEqual(minRows)
      const overflowX = await page
        .locator('.history-panel')
        .evaluate((el) => el.parentElement!.scrollWidth - el.parentElement!.clientWidth)
      expect(overflowX).toBeLessThanOrEqual(0)
      await expectNoOverflow(page)
      await page.getByRole('button', { name: '対局履歴を閉じる' }).click()
      expect(await board()).toEqual(before)
    })
  }
})

test.describe('対局の再生（リデザイン #101）', () => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1280, height: 720 }
  ]) {
    test(`${viewport.width}×${viewport.height} では、再生のダイアログが画面に収まり、対局と同じ配置で前後の移動と「閉じる」が使える`, async ({
      page
    }) => {
      await page.setViewportSize(viewport)
      await page.goto('/?scenario=history')
      await page.getByRole('button', { name: '対局履歴を開く' }).click()
      await page.locator('.history-panel__replay').first().click()
      const dialog = page.getByRole('dialog', { name: '対局の再生' })
      await expect(dialog).toBeVisible()

      const box = async (selector: string) => {
        const b = await dialog.locator(selector).first().boundingBox()
        if (!b) throw new Error(`${selector} が見えない`)
        return b
      }
      const d = await box(':scope')
      expect(d.y).toBeGreaterThanOrEqual(0)
      expect(d.y + d.height).toBeLessThanOrEqual(viewport.height)

      // 後手の帯・盤・先手の帯が上から順に並び、棋譜は盤の右
      const gote = await box('.replay-dialog__band--gote')
      const board = await box('.board__grid')
      const sente = await box('.replay-dialog__band--sente')
      const records = await box('.replay-dialog__records')
      expect(gote.y + gote.height).toBeLessThanOrEqual(board.y)
      expect(board.y + board.height).toBeLessThanOrEqual(sente.y)
      expect(records.x).toBeGreaterThanOrEqual(board.x + board.width)

      // 前後の移動・書き出し・閉じるが画面の中にあり、押せる
      for (const name of ['最初へ', '1手戻る', '閉じる', '棋譜をコピー']) {
        const b = await dialog.getByRole('button', { name }).boundingBox()
        expect(b, name).not.toBeNull()
        expect(b!.y + b!.height, name).toBeLessThanOrEqual(viewport.height)
      }
      await dialog.getByRole('button', { name: '1手戻る' }).click()
      await expect(dialog.getByRole('button', { name: '1手進む' })).toBeEnabled()
      const scroll = await dialog.evaluate((el) => el.scrollHeight - el.clientHeight)
      expect(scroll).toBeLessThanOrEqual(0)
      await dialog.getByRole('button', { name: '閉じる' }).click()
      await expect(dialog).toBeHidden()
    })
  }
})

test('1280px の終局後でも、長い名前と 1 時間を超えた時間で、ヘッダーが 1 段に収まる', async ({
  page
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/?scenario=checkmate')
  const banner = page.getByRole('banner')
  await expect(banner.getByRole('button', { name: '新しい対局を始める' })).toBeVisible()
  await banner.evaluate((header) => {
    header.querySelector('.app-header__mode')!.firstChild!.textContent = 'ストーリー'
    header.querySelector('.app-header__time-value')!.textContent = '1:23:45'
  })
  const guide = await banner.getByRole('button', { name: '遊び方' }).boundingBox()
  expect(guide!.x + guide!.width).toBeLessThanOrEqual(1280 - 24)
  expect((await banner.boundingBox())!.height).toBeLessThanOrEqual(65)
})

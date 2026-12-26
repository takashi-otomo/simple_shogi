import { expect, test, type Page } from '@playwright/test'
import { parseMoveCode } from '../src/domain/shogi/moveCode'
import { handPieceChar } from '../src/domain/shogi/pieces'
import { squareName } from '../src/domain/shogi/square'
import { TSUME_PROBLEMS } from '../src/domain/tsume/problems'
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

/** 一覧のダイアログから問題を開いて始める */
async function openProblem(page: Page, moves: string, title: string) {
  await page.getByRole('button', { name: '一覧から選ぶ' }).click()
  await page.getByRole('button', { name: new RegExp(`^${moves} \\d+問中`) }).click()
  await page.getByRole('button', { name: new RegExp(`^${title}`) }).click()
  await begin(page)
}

const press = (page: Page, square: string) => cell(page, square).click()

test('第 1 問を間違えてやり直し、正解して次の問題へ進む', async ({ page }) => {
  await openTsume(page)
  const status = page.getByRole('status')
  const gold = page.getByRole('button', { name: '金 1枚' })

  await gold.click()
  await press(page, '３二')
  await expect(status).toHaveText('△同玉と取られて、詰みません。')
  await expect(cell(page, '３二')).toHaveAttribute('data-refuted', 'true')

  await page.getByRole('button', { name: 'もう一度' }).click()
  await gold.click()
  await press(page, '３三')
  await expect(status).toHaveText('王手になっていません。王手を続けて詰ませましょう。')

  await page.getByRole('button', { name: 'もう一度' }).click()
  await gold.click()
  await press(page, '２二')
  await expect(status).toContainText('正解！ 相手の玉が詰みました。')

  await page.getByRole('button', { name: '次の問題' }).click()
  await begin(page)
  await expect(page.getByRole('heading', { name: '1手詰 第2問' })).toBeVisible()
  await expect(page.getByText('1手詰 1 / 35問 正解')).toBeVisible()
  await page.getByRole('button', { name: '一覧から選ぶ' }).click()
  await expect(
    page.getByRole('button', { name: /^1手詰 第1問 正解済み 最短 .+ 目安1分 / })
  ).toBeVisible()
})

test('成るかどうかを選んで正解する', async ({ page }) => {
  await openTsume(page)
  await openProblem(page, '1手詰', '1手詰 第4問')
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
  await openProblem(page, '3手詰', '3手詰 第1問')
  await press(page, '２二')
  await press(page, '２一')
  await expect(cell(page, '２一')).toHaveAccessibleName('２一 後手の玉')
  await page.getByRole('button', { name: '銀 1枚' }).click()
  await press(page, '１二')
  await expect(page.getByRole('status')).toContainText('正解！ 相手の玉が詰みました。')
})

test('13 手詰を、相手の 6 回の応手をはさんで最後まで解く', async ({ page }) => {
  await openTsume(page)
  await openProblem(page, '13手詰', '13手詰 第1問')
  const { solution } = TSUME_PROBLEMS.find((problem) => problem.solution.length === 13)!
  for (let i = 0; i < solution.length; i += 2) {
    const move = parseMoveCode(solution[i])
    if (move.kind === 'drop') {
      await page
        .getByRole('button', { name: new RegExp(`^${handPieceChar(move.pieceType)} \\d枚`) })
        .click()
    } else {
      await press(page, squareName(move.from))
    }
    await press(page, squareName(move.to))
    if (move.kind === 'move' && move.promote !== undefined) {
      await page
        .getByRole('dialog', { name: '成りますか？' })
        .getByRole('button', { name: move.promote ? '成る' : '成らない', exact: true })
        .click()
    }
    if (i + 1 < solution.length) await expect(page.getByRole('status')).toContainText('相手は')
  }
  await expect(page.getByRole('status')).toContainText('正解！ 相手の玉が詰みました。')
})

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`相手の駒が元のマスから行き先まで動く（動きの設定: ${reducedMotion}）`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion })
    await openTsume(page)
    await openProblem(page, '3手詰', '3手詰 第1問')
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

test('ヒントを 2 段階で見て解き、使った数が残る', async ({ page }) => {
  await openTsume(page)
  await page.getByRole('button', { name: 'ヒントを見る' }).click()
  await expect(page.getByRole('status')).toHaveText('ヒント：持ち駒の金を使います')
  await page.getByRole('button', { name: '行き先も見る' }).click()
  await expect(page.getByRole('status')).toHaveText('ヒント：次の手は▲２二金打')
  await expect(cell(page, '２二')).toHaveCSS('box-shadow', /inset/)
  await page.getByRole('button', { name: '金 1枚' }).click()
  await press(page, '２二')
  await expect(page.getByRole('status')).toContainText('・ヒント 2/2・最短記録')
  await page.getByRole('button', { name: '一覧から選ぶ' }).click()
  await expect(
    page.getByRole('button', { name: /^1手詰 第1問 正解済み .+ヒント 2\/2$/ })
  ).toBeVisible()
})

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
  await page.getByRole('button', { name: '一覧から選ぶ' }).click()
  const numbers = page.getByRole('button', { name: /手詰 第\d+問/ })
  await expect(numbers).toHaveCount(35)
  await page.getByRole('combobox', { name: '難易度' }).selectOption({ label: '★2 易しい' })
  // ボタンに出ている問題の数だけ、番号が並ぶ
  for (const moves of ['1手詰', '3手詰']) {
    const tab = page.getByRole('button', { name: new RegExp(`^${moves} \\d+問中`) })
    await tab.click()
    const count = Number(/(\d+)問中/.exec((await tab.getAttribute('aria-label')) ?? '')?.[1])
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(35)
    await expect(numbers).toHaveCount(count)
  }
})

for (const { width, height, scrolls } of [
  { width: 1440, height: 900, scrolls: false },
  { width: 1280, height: 720, scrolls: false },
  // 狭い画面では、一覧の中を縦にスクロールしてよい
  { width: 390, height: 844, scrolls: true }
]) {
  test(`${width}x${height}: 1〜13 手詰で 1 ページが満杯でも、一覧がはみ出さない`, async ({
    page
  }) => {
    await page.setViewportSize({ width, height })
    await openTsume(page)
    // ヒントを使って 1 問目を解き、時間・目安・ヒントの数が入ったマスを作る
    await page.getByRole('button', { name: 'ヒントを見る' }).click()
    await page.getByRole('button', { name: '金 1枚' }).click()
    await press(page, '２二')
    await page.getByRole('button', { name: '一覧から選ぶ' }).click()
    // 1 ページが満杯になる手数はまだないので、手数 7 つ・40 問・ページ送りありの表示を、いまの部品の写しで作る
    await page.evaluate(() => {
      const fill = (selector: string, count: number, edit: (el: Element, i: number) => void) => {
        const list = document.querySelector(selector)!
        const first = list.firstElementChild!
        list.replaceChildren(
          ...Array.from({ length: count }, (_, i) => {
            const copy = first.cloneNode(true) as Element
            edit(copy, i)
            return copy
          })
        )
      }
      fill('.tsume-list__tabs', 7, (el, i) => {
        el.firstChild!.textContent = String(i * 2 + 1)
        el.querySelector('span')!.textContent = '100/100'
      })
      fill('.tsume-list__problems', 40, (el, i) => {
        el.querySelector('.tsume-list__index')!.firstChild!.textContent = String(i + 161)
        el.querySelector('.tsume-list__hints')!.textContent = 'ヒ14'
        // マスに出る、いちばん長い時間
        el.querySelector('.tsume-list__time')!.textContent = '9:59.9 / 3分'
      })
      const pager = document.createElement('div')
      pager.className = 'tsume-list__pager'
      const button = document.querySelector('.dialog__actions button')!
      pager.append(button.cloneNode(true), '1 / 3 ページ', button.cloneNode(true))
      document.querySelector('.tsume-list__problems')!.after(pager)
    })
    const over = await page.locator('.tsume-list').evaluate((el) => {
      const box = el.getBoundingClientRect()
      return {
        x: el.scrollWidth - el.clientWidth,
        y: el.scrollHeight - el.clientHeight,
        bottom: Math.max(0, box.bottom - innerHeight),
        cells: [...el.querySelectorAll('.tsume-list__number, .tsume-list__tab')].filter(
          (cell) => cell.scrollWidth > cell.clientWidth
        ).length
      }
    })
    expect(over).toEqual({ x: 0, y: scrolls ? expect.any(Number) : 0, bottom: 0, cells: 0 })
  })
}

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
  await expect(page.getByRole('status')).toContainText(
    '0:12.4 / 目安1分 ◎ 優秀・ヒントなし・最短記録'
  )
  await page.clock.runFor(5000)
  await expect(page.getByRole('timer')).toHaveText('0:12.4')

  await page.reload()
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.getByRole('button', { name: '詰将棋', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('0:12.4 / 目安1分 ◎ 優秀')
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

    const choose = page.getByRole('button', { name: '一覧から選ぶ' })
    const top = await choose.evaluate((el) => el.getBoundingClientRect().top + scrollY)
    await page.getByRole('button', { name: '金 1枚' }).click()
    await press(page, '２二')
    await expect(page.getByRole('status')).toContainText('正解！')
    expect(await choose.evaluate((el) => el.getBoundingClientRect().top + scrollY)).toBe(top)

    const over = await page.evaluate(() => {
      const root = document.documentElement
      // スマホの幅では、右の欄がない（#213）
      const panel = document.querySelector('.record-panel__body')
      return {
        x: root.scrollWidth - root.clientWidth,
        y: root.scrollHeight - root.clientHeight,
        panel: panel ? panel.scrollHeight - panel.clientHeight : 0
      }
    })
    expect(over.x).toBeLessThanOrEqual(0)
    if (fits) expect(over).toEqual({ x: 0, y: 0, panel: 0 })
  })
}

for (const width of [360, 390, 1280]) {
  test(`幅 ${width}: 不正解の長い文言でも、画面からはみ出さない`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    await openTsume(page)
    for (const text of [
      '王手になっていません。王手を続けて詰ませましょう。',
      '△４一成銀引と合駒されて、詰みません。'
    ]) {
      const { left, right } = await page.evaluate((message) => {
        document.querySelector('.turn-indicator__label')!.textContent = message
        const box = document.querySelector('.turn-indicator')!.getBoundingClientRect()
        return { left: box.left, right: box.right }
      }, text)
      expect(left).toBeGreaterThanOrEqual(0)
      expect(right).toBeLessThanOrEqual(width)
    }
  })
}

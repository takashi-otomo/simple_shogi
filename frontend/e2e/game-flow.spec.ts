/**
 * 対局の流れの E2E テスト。開始から指し手、成り、王手、終局、待った、やり直し、時計、ダイアログ操作まで。
 * 期待値は docs/feature-spec.md と docs/react-design.md の仕様に合わせる。
 */
import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  cell,
  drop,
  hand,
  hintedSquares,
  kifu,
  modePicker,
  move,
  openFresh,
  pickMode,
  startGame
} from './helpers'

const header = (page: Page): Locator => page.getByRole('banner')
// 手番の表示は盤のすぐ上の状態の行にある（リデザイン #99）
const turnStatus = (page: Page): Locator => page.locator('.app__status').getByRole('status')
const headerButton = (page: Page, name: string): Locator =>
  header(page).getByRole('button', { name, exact: true })
const dialogOf = (page: Page, name: string): Locator => page.getByRole('dialog', { name })
const dialogButton = (dialog: Locator, name: string): Locator =>
  dialog.getByRole('button', { name, exact: true })
/** 対局者の欄。記号と名前は別の要素なので、盤の左右の欄で探す */
const plate = (page: Page, mark: '▲ 先手' | '△ 後手'): Locator =>
  page.locator(
    mark === '▲ 先手' ? '.player-band--sente .player-plate' : '.player-band--gote .player-plate'
  )

const startDialog = (page: Page): Locator => dialogOf(page, '対人戦')
const promotionDialog = (page: Page): Locator => dialogOf(page, '成りますか？')
const resetDialog = (page: Page): Locator => dialogOf(page, '初めからやり直しますか？')

/** 期待するマスの一覧を hintedSquares と同じ順に並べる */
const squares = (...names: string[]): string[] => [...names].sort()

async function openAndStart(page: Page): Promise<void> {
  await openFresh(page)
  await startGame(page)
}

/** 時計を止めた状態で対局を始める。以後の時間は page.clock.runFor でだけ進む */
async function openWithPausedClock(page: Page): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T09:00:00+09:00') })
  await openFresh(page)
  await page.clock.pauseAt(new Date('2026-01-01T10:00:00+09:00'))
  await startGame(page)
}

/** ▲７六歩 △３四歩 */
async function openBishopLines(page: Page): Promise<void> {
  await move(page, '７七', '７六')
  await move(page, '３三', '３四')
}

/** ▲６二角不成 まで進める（後手の玉に王手がかかる） */
async function playUntilCheck(page: Page): Promise<void> {
  await move(page, '７七', '７六')
  await move(page, '７一', '６二')
  await move(page, '８八', '４四')
  await move(page, '５三', '５四')
  await move(page, '４四', '６二', false)
}

/** ▲５三銀打 で詰むまで進める */
async function playUntilMate(page: Page): Promise<void> {
  await playUntilCheck(page)
  await move(page, '５一', '５二')
  await drop(page, 'sente', '銀', '５三')
}

/** 次の ▲９一香 で強制成りになる局面まで進める */
async function playUntilForcedPromotion(page: Page): Promise<void> {
  await move(page, '９七', '９六')
  await move(page, '３三', '３四')
  await move(page, '９六', '９五')
  await move(page, '４三', '４四')
  await move(page, '９五', '９四')
  await move(page, '９三', '９四')
  await move(page, '９九', '９四')
  await move(page, '５三', '５四')
}

async function expectInitialBoard(page: Page): Promise<void> {
  await expect(page.locator('.board .board-cell[aria-label*=" "]')).toHaveCount(40)
  await expect(cell(page, '７七')).toHaveAccessibleName('７七 先手の歩')
  await expect(cell(page, '８八')).toHaveAccessibleName('８八 先手の角')
  await expect(cell(page, '３三')).toHaveAccessibleName('３三 後手の歩')
  await expect(page.locator('.komadai__piece[data-held]')).toHaveCount(0)
}

test.describe('開始ダイアログ', () => {
  test.beforeEach(async ({ page }) => {
    await openFresh(page)
    await pickMode(page, '対人戦')
  })

  test('遊び方を選ぶと設定の画面が出て、対局前の状態になっている', async ({ page }) => {
    const dialog = startDialog(page)
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(
      '先手（手前側）から指します。「対局を始める」を押すと時計が動き出します。'
    )
    await expect(dialog).toContainText('持ち時間はなく、使った時間を記録します')
    await expect(dialogButton(dialog, '戻る')).toBeVisible()
    await expect(dialogButton(dialog, '対局を始める')).toBeFocused()
    await expect(turnStatus(page)).toHaveText('対局前です')
    await expect(headerButton(page, '投了')).toBeDisabled()
    await expectInitialBoard(page)
  })

  test('「対局を始める」で対局が始まる', async ({ page }) => {
    await startGame(page)
    await expect(turnStatus(page)).toContainText('先手の番です')
    await expect(turnStatus(page)).toContainText('1手目')
    await expect(headerButton(page, '投了')).toBeEnabled()
    await expect(headerButton(page, '対局を始める')).toBeHidden()
  })

  test('Enter キーで対局が始まる', async ({ page }) => {
    await expect(startDialog(page)).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(startDialog(page)).toBeHidden()
    await expect(turnStatus(page)).toContainText('先手の番です')
  })

  test('「戻る」で、対局を始めずに遊び方を選び直せる', async ({ page }) => {
    await dialogButton(startDialog(page), '戻る').focus()
    await page.keyboard.press('Enter')
    await expect(startDialog(page)).toBeHidden()
    await expect(modePicker(page)).toBeVisible()
    await expect(turnStatus(page)).toHaveText('対局前です')
  })

  for (const way of ['閉じる', 'Esc'] as const) {
    test(`遊び方を ${way} で閉じた後は、ヘッダーの「対局を始める」で選び直せる`, async ({
      page
    }) => {
      await dialogButton(startDialog(page), '戻る').click()
      if (way === 'Esc') await page.keyboard.press('Escape')
      else await dialogButton(modePicker(page), '閉じる').click()
      await expect(page.getByRole('dialog')).toBeHidden()
      await expect(turnStatus(page)).toHaveText('対局前です')
      await expect(headerButton(page, '投了')).toBeDisabled()

      await headerButton(page, '対局を始める').click()
      await startGame(page)
      await expect(turnStatus(page)).toContainText('先手の番です')
      await expect(headerButton(page, '投了')).toBeEnabled()
    })
  }

  test('開始前は盤を押しても何も起きない', async ({ page }) => {
    // ダイアログが出る前に Esc を押すと効かず、後から出たダイアログが盤の操作をふさぐ
    await expect(startDialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(modePicker(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toBeHidden()
    await cell(page, '７七').click()
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
    expect(await hintedSquares(page)).toEqual([])
    await cell(page, '７六').click()
    await expectInitialBoard(page)
    await expect(turnStatus(page)).toHaveText('対局前です')
  })
})

test.describe('駒の選択と移動', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
  })

  const cases = [
    { title: '▲７七歩は ７六 のみ', from: '７七', expected: ['７六'] },
    { title: '▲８八角は動けない', from: '８八', expected: [] },
    {
      title: '▲２八飛は横の６マス',
      from: '２八',
      expected: ['１八', '３八', '４八', '５八', '６八', '７八']
    },
    { title: '▲５九王は前の３マス', from: '５九', expected: ['４八', '５八', '６八'] },
    { title: '▲８九桂は動けない', from: '８九', expected: [] }
  ]
  for (const { title, from, expected } of cases) {
    test(`移動先の表示: ${title}`, async ({ page }) => {
      await cell(page, from).click()
      await expect(cell(page, from)).toHaveAttribute('data-state', 'selected')
      expect(await hintedSquares(page)).toEqual(squares(...expected))
    })
  }

  test('角道が開くと、移動先と取れる駒が表示される', async ({ page }) => {
    await openBishopLines(page)
    await cell(page, '８八').click()
    expect(await hintedSquares(page)).toEqual(
      squares('７七', '６六', '５五', '４四', '３三', '２二')
    )
    await expect(cell(page, '２二')).toHaveAttribute('data-state', 'capture')
    await expect(cell(page, '３三')).toHaveAttribute('data-state', 'hint')
  })

  test('同じ駒をもう一度押すと選択が解除される', async ({ page }) => {
    await cell(page, '７七').click()
    await cell(page, '７七').click()
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
    expect(await hintedSquares(page)).toEqual([])
  })

  test('Esc で選択が解除される', async ({ page }) => {
    await cell(page, '７七').click()
    await expect(cell(page, '７六')).toHaveAttribute('data-state', 'hint')
    await page.keyboard.press('Escape')
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
    expect(await hintedSquares(page)).toEqual([])
  })

  test('別の自分の駒を押すと持ち替える', async ({ page }) => {
    await cell(page, '７七').click()
    await cell(page, '２七').click()
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
    await expect(cell(page, '２七')).toHaveAttribute('data-state', 'selected')
    expect(await hintedSquares(page)).toEqual(['２六'])
  })

  test('相手の駒や空きマスを押しても選択されない', async ({ page }) => {
    for (const square of ['３三', '５五']) {
      await cell(page, square).click()
      await expect(cell(page, square)).not.toHaveAttribute('data-state', 'selected')
      expect(await hintedSquares(page)).toEqual([])
    }
  })

  test('動けないマスを押しても指されず、選択が解除される', async ({ page }) => {
    await cell(page, '７七').click()
    await cell(page, '７五').click()
    await expect(cell(page, '７七')).toHaveAccessibleName('７七 先手の歩')
    await expect(cell(page, '７七')).toHaveAttribute('data-state', 'piece')
    await expect(cell(page, '７五')).toHaveAccessibleName('７五')
    await expect(page.getByText('まだ一手も指していません')).toBeVisible()
    await expect(turnStatus(page)).toContainText('先手の番です')
  })
})

test.describe('手番交代・棋譜・駒を取る', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
  })

  test('指すたびに手番と手数が替わる', async ({ page }) => {
    await move(page, '７七', '７六')
    await expect(turnStatus(page)).toContainText('後手の番です')
    await expect(turnStatus(page)).toContainText('2手目')
    await move(page, '３三', '３四')
    await expect(turnStatus(page)).toContainText('先手の番です')
    await expect(turnStatus(page)).toContainText('3手目')
  })

  test('角交換の棋譜が「成」「同」で表記される', async ({ page }) => {
    await openBishopLines(page)
    await move(page, '８八', '２二', true)
    await move(page, '３一', '２二')
    expect(await kifu(page)).toEqual(['▲７六歩', '△３四歩', '▲２二角成', '△同銀'])
    await expect(page.getByRole('region', { name: '棋譜' })).toContainText('4手')
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 後手の銀')
  })

  test('取った駒は駒台に入り、成り駒は元の駒に戻る', async ({ page }) => {
    await openBishopLines(page)
    await move(page, '８八', '２二', true)
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 先手の馬')
    await expect(hand(page, 'sente', '角')).toHaveAccessibleName('角 1枚')
    // 手番でない側の持ち駒は押せない
    await expect(hand(page, 'sente', '角')).toBeDisabled()

    await move(page, '３一', '２二')
    await expect(hand(page, 'gote', '角')).toHaveAccessibleName('角 1枚')
    await expect(hand(page, 'gote', '馬')).toHaveCount(0)
    await expect(hand(page, 'sente', '角')).toBeEnabled()
  })
})

test.describe('成り', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await cell(page, '８八').click()
    await cell(page, '２二').click()
  })

  test('敵陣に入ると成りの確認が出る', async ({ page }) => {
    const dialog = promotionDialog(page)
    await expect(dialog).toContainText('角が敵陣（２二）に入ります。成ると「馬」になります。')
    await expect(dialog).toContainText('角のまま')
    await expect(dialogButton(dialog, '成らない')).toBeVisible()
    await expect(dialogButton(dialog, '成る')).toBeFocused()
  })

  test('「成る」を選ぶと馬になり、棋譜に「成」が付く', async ({ page }) => {
    await dialogButton(promotionDialog(page), '成る').click()
    await expect(promotionDialog(page)).toBeHidden()
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 先手の馬')
    expect((await kifu(page)).at(-1)).toBe('▲２二角成')
  })

  test('「成らない」を選ぶと角のままで、棋譜に「不成」が付く', async ({ page }) => {
    await dialogButton(promotionDialog(page), '成らない').click()
    await expect(promotionDialog(page)).toBeHidden()
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 先手の角')
    expect((await kifu(page)).at(-1)).toBe('▲２二角不成')
  })

  test('Esc や背景のクリックでは閉じず、指し手は確定しない', async ({ page }) => {
    await page.keyboard.press('Escape')
    await expect(promotionDialog(page)).toBeVisible()
    await page.mouse.click(5, 5)
    await expect(promotionDialog(page)).toBeVisible()
    await expect(cell(page, '８八')).toHaveAccessibleName('８八 先手の角')
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 後手の角')
    expect(await kifu(page)).toEqual(['▲７六歩', '△３四歩'])
  })
})

test.describe('強制成り', () => {
  test('行き所のない段へ進むと自動で成り、通知は5秒で消える', async ({ page }) => {
    await openWithPausedClock(page)
    await playUntilForcedPromotion(page)
    await move(page, '９四', '９一')

    await expect(promotionDialog(page)).toBeHidden()
    await expect(cell(page, '９一')).toHaveAccessibleName('９一 先手の成香')
    expect((await kifu(page)).at(-1)).toBe('▲９一香成')

    const toast = page.getByRole('status').filter({ hasText: '自動で成りました' })
    await expect(toast).toContainText(
      '香は一段目では動けないため、成りを選ばずに「成香」になりました（▲９一香成）。'
    )
    await page.clock.runFor(4900)
    await expect(toast).toBeVisible()
    await page.clock.runFor(200)
    await expect(toast).toBeHidden()
  })

  test('次の手を指すと通知は消える', async ({ page }) => {
    await openWithPausedClock(page)
    await playUntilForcedPromotion(page)
    await move(page, '９四', '９一')
    const toast = page.getByRole('status').filter({ hasText: '自動で成りました' })
    await expect(toast).toBeVisible()
    await move(page, '５四', '５五')
    await expect(toast).toBeHidden()
  })
})

test.describe('王手', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
    await playUntilCheck(page)
  })

  test('手番表示が「王手されています」になり、王のマスが示される', async ({ page }) => {
    await expect(turnStatus(page)).toContainText('王手されています')
    await expect(turnStatus(page)).toContainText('6手目')
    await expect(cell(page, '５一')).toHaveAttribute('data-state', 'check')
  })

  test('王手を防がない手は指せない', async ({ page }) => {
    await cell(page, '３三').click()
    expect(await hintedSquares(page)).toEqual([])
    await cell(page, '３四').click()
    await expect(cell(page, '３三')).toHaveAccessibleName('３三 後手の歩')
    await expect(cell(page, '３四')).toHaveAccessibleName('３四')
    expect(await kifu(page)).toHaveLength(5)
  })

  test('王手している駒を取る手は指せ、王手の表示が消える', async ({ page }) => {
    await cell(page, '６一').click()
    expect(await hintedSquares(page)).toEqual(['６二'])
    await cell(page, '６二').click()
    expect((await kifu(page)).at(-1)).toBe('△同金')
    await expect(turnStatus(page)).toContainText('先手の番です')
    await expect(page.locator('.board-cell[data-state="check"]')).toHaveCount(0)
  })
})

test.describe('詰み', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
    await playUntilMate(page)
  })

  test('詰むと結果ダイアログに「先手の勝ち」が出る', async ({ page }) => {
    const dialog = dialogOf(page, '先手の勝ち')
    await expect(dialog).toContainText('後手の玉が詰みました。結果を対局履歴に保存しました。')
    await expect(dialog.getByRole('listitem').filter({ hasText: '手数' })).toContainText('7手')
    await expect(dialogButton(dialog, '新しい対局を始める')).toBeFocused()
    expect(await kifu(page)).toEqual([
      '▲７六歩',
      '△６二銀',
      '▲４四角',
      '△５四歩',
      '▲６二角不成',
      '△５二玉',
      '▲５三銀打'
    ])
  })

  for (const way of ['盤面を見る', 'Esc'] as const) {
    test(`${way} で閉じると終局の盤面が確認できる`, async ({ page }) => {
      const dialog = dialogOf(page, '先手の勝ち')
      await expect(dialog).toBeVisible()
      if (way === 'Esc') await page.keyboard.press('Escape')
      else await dialogButton(dialog, way).click()
      await expect(dialog).toBeHidden()
      await expect(turnStatus(page)).toHaveText('先手の勝ちで終わりました')
      await expect(cell(page, '５三')).toHaveAccessibleName('５三 先手の銀')
      await expect(cell(page, '５二')).toHaveAttribute('data-state', 'check')
      await expect(headerButton(page, '投了')).toBeDisabled()
      await expect(headerButton(page, '新しい対局を始める')).toBeVisible()
      // 終局後は駒を選べない
      await cell(page, '７六').click()
      expect(await hintedSquares(page)).toEqual([])
    })
  }

  test('ヘッダーの「新しい対局を始める」で初期局面の開始ダイアログに戻る', async ({ page }) => {
    await dialogButton(dialogOf(page, '先手の勝ち'), '盤面を見る').click()
    await headerButton(page, '新しい対局を始める').click()
    await expect(startDialog(page)).toBeVisible()
    await expectInitialBoard(page)
    await expect(page.getByText('対局はまだ始まっていません')).toBeVisible()
    await expect(turnStatus(page)).toHaveText('対局前です')
  })

  test('結果ダイアログの「新しい対局を始める」から次の対局を指せる', async ({ page }) => {
    await dialogButton(dialogOf(page, '先手の勝ち'), '新しい対局を始める').click()
    await startGame(page)
    await expectInitialBoard(page)
    await move(page, '７七', '７六')
    expect(await kifu(page)).toEqual(['▲７六歩'])
  })
})

test.describe('直前の手と詰みの見せ場', () => {
  test('直前の手の行き先と元のマスに印が付き、待ったで 1 つ前の手に戻る', async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await expect(cell(page, '３四')).toHaveAttribute('data-last', 'to')
    await expect(cell(page, '３三')).toHaveAttribute('data-last', 'from')

    await headerButton(page, '待った').click()
    await expect(cell(page, '７六')).toHaveAttribute('data-last', 'to')
    await expect(cell(page, '７七')).toHaveAttribute('data-last', 'from')
  })

  test('成った駒は一度だけ裏返り、待ったでは裏返さない', async ({ page }) => {
    await openWithPausedClock(page)
    await move(page, '７七', '７六')
    await move(page, '３三', '３四')
    await move(page, '８八', '２二', true)
    const flipping = page.locator('[data-flipping]')
    await expect(flipping).toHaveCount(1)
    await page.clock.runFor(1000)
    await expect(flipping).toHaveCount(0)
    await move(page, '３一', '２二')
    await headerButton(page, '待った').click()
    await expect(cell(page, '２二')).toHaveAttribute('data-last', 'to')
    await expect(flipping).toHaveCount(0)
  })

  test('裏返っている駒を押している間に裏返しが終わっても、その駒を取れる', async ({ page }) => {
    await openWithPausedClock(page)
    await move(page, '７七', '７六')
    await move(page, '３三', '３四')
    await move(page, '８八', '２二', true)
    await cell(page, '３一').click()
    const flipping = page.locator('[data-flipping]')
    await expect(flipping).toHaveCount(1)
    await cell(page, '２二').hover()
    await page.mouse.down()
    await page.clock.runFor(1000)
    await expect(flipping).toHaveCount(0)
    await page.mouse.up()
    expect((await kifu(page)).at(-1)).toBe('△同銀')
  })

  test('詰みは 1 秒おいて結果を出す', async ({ page }) => {
    await openWithPausedClock(page)
    await playUntilMate(page)
    await expect(turnStatus(page)).toHaveText('先手の勝ちで終わりました')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.clock.runFor(1000)
    await expect(dialogOf(page, '先手の勝ち')).toBeVisible()
  })

  test('詰みの結果は、待っている間のキー操作ですぐに出る', async ({ page }) => {
    await openWithPausedClock(page)
    await playUntilMate(page)
    await page.keyboard.press('Enter')
    await expect(dialogOf(page, '先手の勝ち')).toBeVisible()
  })
})

test.describe('投了', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
  })

  test('確認ダイアログで「対局を続ける」を選ぶと対局が続く', async ({ page }) => {
    await headerButton(page, '投了').click()
    const dialog = dialogOf(page, '先手が投了しますか？')
    await expect(dialog).toContainText(
      '投了すると後手の勝ちで対局が終わり、結果が対局履歴に保存されます。'
    )
    await expect(dialogButton(dialog, '対局を続ける')).toBeFocused()
    await dialogButton(dialog, '対局を続ける').click()
    await expect(dialog).toBeHidden()
    await expect(turnStatus(page)).toContainText('先手の番です')
    await move(page, '７七', '７六')
  })

  test('確認ダイアログは Esc でも取り消せる', async ({ page }) => {
    await headerButton(page, '投了').click()
    const dialog = dialogOf(page, '先手が投了しますか？')
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(headerButton(page, '投了')).toBeEnabled()
  })

  for (const { loser, winner } of [
    { loser: '先手', winner: '後手' },
    { loser: '後手', winner: '先手' }
  ]) {
    test(`${loser}が投了すると${winner}の勝ちになる`, async ({ page }) => {
      if (loser === '後手') await move(page, '７七', '７六')
      await headerButton(page, '投了').click()
      await dialogButton(dialogOf(page, `${loser}が投了しますか？`), '投了する').click()

      const result = dialogOf(page, `${winner}の勝ち`)
      await expect(result).toContainText(`${loser}が投了しました。結果を対局履歴に保存しました。`)
      await dialogButton(result, '盤面を見る').click()
      await expect(turnStatus(page)).toHaveText(`${winner}の勝ちで終わりました`)
      await expect(headerButton(page, '投了')).toBeDisabled()
    })
  }
})

test.describe('待った', () => {
  const undo = (page: Page): Locator => headerButton(page, '待った')

  test('対局前と、1 手も指していないときは無効', async ({ page }) => {
    await openFresh(page)
    await dialogButton(modePicker(page), '閉じる').click()
    await expect(undo(page)).toBeDisabled()
    await headerButton(page, '対局を始める').click()
    await startGame(page)
    await expect(undo(page)).toBeDisabled()
  })

  test('1 手戻すと、確認なしで指す前の局面と手番に戻る', async ({ page }) => {
    await openAndStart(page)
    await move(page, '７七', '７六')
    await undo(page).click()

    await expect(page.getByRole('dialog')).toBeHidden()
    await expectInitialBoard(page)
    await expect(page.getByRole('region', { name: '棋譜' })).toContainText('0手')
    await expect(turnStatus(page)).toContainText('先手の番です')
    await expect(turnStatus(page)).toContainText('1手目')
    await expect(undo(page)).toBeDisabled()
  })

  test('駒を取った手を戻すと、駒台の駒が消えて取られた駒が盤に戻る', async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await move(page, '８八', '２二', true)
    await move(page, '３一', '２二')
    await undo(page).click()

    // 持ち駒の枠は固定なので消えず、0 枚になって押せなくなる（#109）
    await expect(hand(page, 'gote', '角')).toHaveAccessibleName('角 0枚')
    await expect(hand(page, 'gote', '角')).toBeDisabled()
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 先手の馬')
    await expect(cell(page, '３一')).toHaveAccessibleName('３一 後手の銀')
    await expect(hand(page, 'sente', '角')).toHaveAccessibleName('角 1枚')
    await expect(turnStatus(page)).toContainText('後手の番です')
  })

  test('続けて 2 回押すと 2 手戻る', async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await move(page, '２七', '２六')
    await undo(page).click()
    await undo(page).click()

    expect(await kifu(page)).toEqual(['▲７六歩'])
    await expect(cell(page, '３三')).toHaveAccessibleName('３三 後手の歩')
    await expect(cell(page, '２七')).toHaveAccessibleName('２七 先手の歩')
    await expect(turnStatus(page)).toContainText('後手の番です')
  })

  test('成った手を戻すと、駒は成る前に戻る', async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await move(page, '８八', '２二', true)
    await undo(page).click()

    await expect(cell(page, '８八')).toHaveAccessibleName('８八 先手の角')
    await expect(cell(page, '２二')).toHaveAccessibleName('２二 後手の角')
    await expect(page.locator('.komadai__piece[data-held]')).toHaveCount(0)
    expect(await kifu(page)).toEqual(['▲７六歩', '△３四歩'])

    // 戻した後は、あらためて成らない手を指せる
    await move(page, '８八', '２二', false)
    expect((await kifu(page)).at(-1)).toBe('▲２二角不成')
  })

  test('終局後は無効', async ({ page }) => {
    await openAndStart(page)
    await move(page, '７七', '７六')
    await expect(undo(page)).toBeEnabled()
    await headerButton(page, '投了').click()
    await dialogButton(dialogOf(page, '後手が投了しますか？'), '投了する').click()
    await dialogButton(dialogOf(page, '先手の勝ち'), '盤面を見る').click()
    await expect(undo(page)).toBeDisabled()
  })
})

test.describe('初めからやり直す', () => {
  test.beforeEach(async ({ page }) => {
    await openAndStart(page)
    await move(page, '７七', '７六')
    await headerButton(page, '初めからやり直す').click()
  })

  test('確認ダイアログでキャンセルすると局面が残る', async ({ page }) => {
    const dialog = resetDialog(page)
    await expect(dialog).toContainText(
      'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。'
    )
    await expect(dialogButton(dialog, 'キャンセル')).toBeFocused()
    await dialogButton(dialog, 'キャンセル').click()
    await expect(dialog).toBeHidden()
    await expect(cell(page, '７六')).toHaveAccessibleName('７六 先手の歩')
    expect(await kifu(page)).toEqual(['▲７六歩'])
    await expect(turnStatus(page)).toContainText('後手の番です')
  })

  test('実行すると初期局面・棋譜なし・開始ダイアログになる', async ({ page }) => {
    await dialogButton(resetDialog(page), 'やり直す').click()
    await expect(resetDialog(page)).toBeHidden()
    await expect(startDialog(page)).toBeVisible()
    await expectInitialBoard(page)
    await expect(page.getByText('対局はまだ始まっていません')).toBeVisible()
    await expect(page.getByRole('region', { name: '棋譜' })).toContainText('0手')
    await expect(page.getByRole('region', { name: '対局履歴' })).toContainText('0局')
    await expect(turnStatus(page)).toHaveText('対局前です')
    await expect(headerButton(page, '投了')).toBeDisabled()
  })
})

test.describe('対局時計', () => {
  const headerTime = (page: Page): Locator => page.locator('.app-header__time-value')

  test.beforeEach(async ({ page }) => {
    await openWithPausedClock(page)
  })

  test('手番側の「この手」と消費時間が進み、指すと止まる', async ({ page }) => {
    const sente = plate(page, '▲ 先手')
    const gote = plate(page, '△ 後手')

    await page.clock.runFor(65_000)
    await expect(headerTime(page)).toHaveText('1:05')
    await expect(sente).toContainText('この手 1:05')
    await expect(sente).toContainText('指す番')
    await expect(sente.locator('.player-plate__total')).toHaveText('1:05')
    await expect(gote.locator('.player-plate__total')).toHaveText('0:00')
    await expect(gote).not.toContainText('この手')

    await move(page, '７七', '７六')
    await expect(sente.locator('.player-plate__total')).toHaveText('1:05')
    await expect(sente).not.toContainText('この手')
    await expect(gote).toContainText('この手 0:00')

    await page.clock.runFor(7_000)
    await expect(gote).toContainText('この手 0:07')
    await expect(gote.locator('.player-plate__total')).toHaveText('0:07')
    await expect(sente.locator('.player-plate__total')).toHaveText('1:05')
    await expect(headerTime(page)).toHaveText('1:12')

    await move(page, '３三', '３四')
    await expect(gote.locator('.player-plate__total')).toHaveText('0:07')
    await expect(sente).toContainText('この手 0:00')
  })

  test('待ったすると手番が戻り、「この手」は 0 から数え直す', async ({ page }) => {
    const sente = plate(page, '▲ 先手')
    await page.clock.runFor(10_000)
    await move(page, '７七', '７六')
    await page.clock.runFor(7_000)
    await headerButton(page, '待った').click()

    await expect(sente).toContainText('この手 0:00')
    await expect(plate(page, '△ 後手').locator('.player-plate__total')).toHaveText('0:07')
    await page.clock.runFor(3_000)
    await expect(sente).toContainText('この手 0:03')
    await expect(headerTime(page)).toHaveText('0:20')
  })

  test('終局すると時計が止まり、結果に使用時間が出る', async ({ page }) => {
    await page.clock.runFor(10_000)
    await move(page, '７七', '７六')
    await page.clock.runFor(20_000)
    await headerButton(page, '投了').click()
    await dialogButton(dialogOf(page, '後手が投了しますか？'), '投了する').click()

    const stats = dialogOf(page, '先手の勝ち').getByRole('listitem')
    await expect(stats.filter({ hasText: '対局時間' })).toContainText('0分30秒')
    await expect(stats.filter({ hasText: '先手の使用時間' })).toContainText('0:10')
    await expect(stats.filter({ hasText: '後手の使用時間' })).toContainText('0:20')

    await page.clock.runFor(60_000)
    await expect(headerTime(page)).toHaveText('0:30')
    await expect(plate(page, '△ 後手').locator('.player-plate__total')).toHaveText('0:20')
    await expect(page.locator('.player-plate__think')).toHaveCount(0)
  })

  test('やり直すと時計が 0 に戻って止まる', async ({ page }) => {
    await page.clock.runFor(10_000)
    await move(page, '７七', '７六')
    await headerButton(page, '初めからやり直す').click()
    await dialogButton(resetDialog(page), 'やり直す').click()
    await page.clock.runFor(30_000)
    await expect(headerTime(page)).toHaveText('0:00')
    await expect(page.locator('.player-plate__total')).toHaveText(['0:00', '0:00'])
  })
})

test.describe('ダイアログのフォーカス', () => {
  /** Tab と Shift+Tab を繰り返しても、フォーカスがダイアログ内の2つのボタンを巡回する */
  async function expectFocusTrapped(page: Page, first: Locator, second: Locator): Promise<void> {
    const startsAtFirst = await first.evaluate((el) => el === document.activeElement)
    const order = startsAtFirst ? [first, second] : [second, first]
    await expect(order[0]).toBeFocused()
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let i = 1; i <= 4; i++) {
        await page.keyboard.press(key)
        await expect(order[i % 2]).toBeFocused()
      }
    }
  }

  async function expectTrappedIn(page: Page, dialog: Locator, names: [string, string]) {
    await expect(dialog).toBeVisible()
    await expectFocusTrapped(page, dialogButton(dialog, names[0]), dialogButton(dialog, names[1]))
  }

  test('開始ダイアログ', async ({ page }) => {
    await openFresh(page)
    // 対局の設定の欄（名前 2 つ・手合割・持ち時間・秒読み。最初は使えない欄を除く）と 2 つのボタンを、Tab で順に巡る
    const dialog = await pickMode(page, '対人戦')
    const order = [
      dialog.getByLabel('先手の名前'),
      dialog.getByLabel('後手の名前'),
      dialog.getByLabel('手合割'),
      dialog.getByLabel('持ち時間'),
      dialog.getByLabel('秒読み'),
      dialogButton(dialog, '戻る'),
      dialogButton(dialog, '対局を始める')
    ]
    await order[0].focus()
    for (let i = 1; i <= order.length; i++) {
      await page.keyboard.press('Tab')
      await expect(order[i % order.length]).toBeFocused()
    }
    for (let i = order.length - 1; i >= 0; i--) {
      await page.keyboard.press('Shift+Tab')
      await expect(order[i]).toBeFocused()
    }
  })

  test('投了と「初めからやり直す」の確認ダイアログ', async ({ page }) => {
    await openAndStart(page)
    await headerButton(page, '投了').click()
    await expectTrappedIn(page, dialogOf(page, '先手が投了しますか？'), [
      '対局を続ける',
      '投了する'
    ])
    await page.keyboard.press('Escape')

    await headerButton(page, '初めからやり直す').click()
    await expectTrappedIn(page, resetDialog(page), ['キャンセル', 'やり直す'])
  })

  test('成りの確認ダイアログ', async ({ page }) => {
    await openAndStart(page)
    await openBishopLines(page)
    await cell(page, '８八').click()
    await cell(page, '２二').click()
    await expectTrappedIn(page, promotionDialog(page), ['成らない', '成る'])
  })

  test('結果ダイアログ', async ({ page }) => {
    await openAndStart(page)
    await headerButton(page, '投了').click()
    await dialogButton(dialogOf(page, '先手が投了しますか？'), '投了する').click()
    await expectTrappedIn(page, dialogOf(page, '後手の勝ち'), ['盤面を見る', '新しい対局を始める'])
  })

  test('確認ダイアログを閉じると、開く前のボタンにフォーカスが戻る', async ({ page }) => {
    await openAndStart(page)
    const reset = headerButton(page, '初めからやり直す')
    await reset.focus()
    await page.keyboard.press('Enter')
    await expect(resetDialog(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(reset).toBeFocused()
  })
})

for (const width of [1279, 1280]) {
  test(`終局後も、ヘッダーの文字が折れたり切れたりしない（幅 ${width}）`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 })
    await openFresh(page)
    await startGame(page)
    await headerButton(page, '投了').click()
    await page.getByRole('dialog').getByRole('button', { name: '投了する' }).click()
    await page.getByRole('button', { name: '盤面を見る' }).click()
    await expect(headerButton(page, '新しい対局を始める')).toBeVisible()
    const parts = header(page).locator('.app-header__mode, .app-header__time, .app-header__actions')
    const broken = await parts.evaluateAll((els) =>
      els.map((el) => el.scrollWidth > el.clientWidth || el.clientHeight > 40)
    )
    expect(broken).toEqual([false, false, false])
  })
}

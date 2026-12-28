/** CPU との対局（#200・#202・#208）の E2E テスト。CPU は本物の Web Worker で考える */
import { expect, test, type Locator, type Page } from '@playwright/test'
import { KOMOREBI_MEMBERS } from '../src/domain/cpu/stories/komorebi'
import { cpuPlateName } from '../src/presentation/cpuCharacters'

const cells = (page: Page) => page.getByRole('grid', { name: '将棋盤' }).getByRole('button')
const kifu = (page: Page) => page.getByRole('list', { name: '棋譜' }).getByRole('listitem')

async function chooseGinta(page: Page) {
  await page.getByRole('button', { name: '相手を変える' }).click()
  await page
    .getByRole('dialog', { name: '相手を選ぶ' })
    .getByRole('button', { name: /ギンタ/ })
    .click()
}

/** 先頭から count 人に勝ったことにしておく。省くと全員 */
const beatMembers = (page: Page, count = KOMOREBI_MEMBERS.length) =>
  page.addInitScript(
    (ids) => {
      const key = 'shogi_story_progress_v1'
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ komorebi: ids }))
    },
    KOMOREBI_MEMBERS.slice(0, count).map(({ id }) => id)
  )

async function startCpuGame(page: Page, side: '先手' | '後手' | '振り駒') {
  await beatMembers(page)
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
  await chooseGinta(page)
  await expect(dialog.getByTestId('cpu-profile')).toContainText('レベル 4・棒銀・平手')
  await dialog.getByLabel('あなたの手番').selectOption(side)
  await dialog.getByRole('button', { name: '対局を始める' }).click()
}

test('先手で指すと、CPU が考えて指し返す', async ({ page }) => {
  await startCpuGame(page, '先手')
  await expect(page.getByText('ギンタ（レベル 4）')).toBeVisible()
  await page.getByRole('button', { name: '７七 先手の歩' }).click()
  await page.getByRole('button', { name: '７六', exact: true }).click()
  await expect(page.getByText('CPU が考えています')).toBeVisible()
  await expect(kifu(page)).toHaveCount(2)
  await expect(page.getByText('先手の番です')).toBeVisible()
})

test('後手なら CPU から指し、盤は自分の駒が手前になる。下から上へ指せる', async ({ page }) => {
  await startCpuGame(page, '後手')
  await expect(cells(page).first()).toHaveAccessibleName(/^１九/)
  await expect(kifu(page)).toHaveCount(1)

  const from = page.getByRole('button', { name: '３三 後手の歩' })
  const to = page.getByRole('button', { name: '３四', exact: true })
  const [a, b] = [await from.boundingBox(), await to.boundingBox()]
  expect(b!.y).toBeLessThan(a!.y)
  await from.click()
  await to.click()
  await expect(kifu(page)).toHaveCount(3)
})

test('「おまかせ」では、来た人物のレベルで始まる', async ({ page }) => {
  await beatMembers(page)
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
  await page.getByRole('button', { name: '相手を変える' }).click()
  await page.getByRole('button', { name: /おまかせ/ }).click()
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  const plates = KOMOREBI_MEMBERS.map((character) =>
    cpuPlateName({ character, level: character.level })
  )
  await expect(page.getByText(new RegExp(`^(${plates.join('|')})$`))).toBeVisible()
})

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 360, height: 740 }
]) {
  test(`相手は 1 人目から順に開き、一覧が画面に収まる（幅 ${viewport.width}）`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await beatMembers(page, 3)
    await page.goto('/')
    const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
    await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
    await expect(dialog.getByTestId('cpu-profile')).toContainText('クルミ')
    await page.getByRole('button', { name: '相手を変える' }).click()
    const picker = page.getByRole('dialog', { name: '相手を選ぶ' })
    await expect(picker.getByRole('button', { name: /^まだ開いていない相手/ })).toHaveCount(15)
    await expect(picker).not.toContainText('ナオ')
    await expect(picker.getByRole('button', { name: '戻る' })).toBeInViewport({ ratio: 1 })
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      )
    ).toBeLessThanOrEqual(0)
    await picker.getByRole('button', { name: /カクロウ/ }).click()
    await dialog.getByRole('button', { name: '対局を始める' }).click()
    await expect(page.getByText('カクロウ（レベル 2）')).toBeVisible()
  })
}

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 360, height: 640 }
]) {
  test(`進行をリセットすると、1 人目からに戻り、読み込み直しても戻らない（幅 ${viewport.width}）`, async ({
    page
  }) => {
    await page.setViewportSize(viewport)
    await beatMembers(page, 3)
    await page.goto('/')
    const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
    await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
    await page.getByRole('button', { name: '相手を変える' }).click()
    const reset = page.getByRole('button', { name: '進行をリセット' })
    await expect(reset).toBeInViewport({ ratio: 1 })
    await reset.click()
    const confirm = page.getByRole('dialog', { name: '進行をリセットしますか？' })
    await expect(confirm.getByRole('button', { name: 'キャンセル' })).toBeFocused()
    await expect(confirm.getByRole('button', { name: 'リセットする' })).toBeInViewport({ ratio: 1 })
    await confirm.getByRole('button', { name: 'リセットする' }).click()
    await expect(dialog.getByTestId('cpu-profile')).toContainText('フウタ')
    await page.getByRole('button', { name: '相手を変える' }).click()
    await expect(reset).toBeDisabled()
    expect(await page.evaluate(() => localStorage.getItem('shogi_story_progress_v1'))).toBe(
      '{"komorebi":[]}'
    )
  })
}

test('振り駒の結果を知らせる', async ({ page }) => {
  await startCpuGame(page, '振り駒')
  await expect(page.getByText('振り駒の結果')).toBeVisible()
  await expect(page.getByText(/あなたは(先手|後手)です/)).toBeVisible()
})

test('キーボードだけで自由対戦に切り替え、強さと戦法を選んで始められる', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('radio', { name: '人', exact: true })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('radio', { name: 'ストーリー' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Tab')
  await expect(dialog.getByRole('radio', { name: 'レベル 3' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Tab')
  await expect(dialog.getByLabel('CPU の戦法')).toBeFocused()
  await page.keyboard.type('矢倉')
  await dialog.getByLabel('あなたの名前').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByText('CPU レベル 4')).toBeVisible()
})

test('自由対戦で CPU が駒を落とすと、CPU が先に指す', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
  await dialog.getByRole('radio', { name: '自由対戦' }).check()
  await dialog.getByLabel('手合割').selectOption('六枚落ち')
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(kifu(page)).toHaveCount(1)
  await expect(cells(page).first()).toHaveAccessibleName(/^９一/)
  await expect(page.getByText('下手の番です')).toBeVisible()
})

test('投了すると CPU の勝ちになり、履歴に CPU のレベルが残る', async ({ page }) => {
  await startCpuGame(page, '先手')
  await page.getByRole('button', { name: '投了' }).click()
  await page.getByRole('button', { name: '投了する' }).click()
  await expect(page.getByRole('dialog', { name: 'CPU の勝ち' })).toBeVisible()
  await page.getByRole('button', { name: '盤面を見る' }).click()
  const history = page.getByRole('region', { name: '対局履歴' })
  await expect(history.getByText('CPU の勝ち（投了）')).toBeVisible()
  await expect(history.getByText('CPU レベル 4')).toBeVisible()
})

test('スマホ幅でも、開始ダイアログの強さが横にはみ出さない', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
  await dialog.getByRole('radio', { name: '自由対戦' }).check()
  const box = await dialog.getByRole('radio', { name: 'レベル 20' }).boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(360)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  // どのレベルの説明も 1 行で、「弱い」「強い」を押し出さない
  for (let level = 1; level <= 20; level += 1) {
    await dialog.getByRole('radio', { name: `レベル ${level}`, exact: true }).check()
    const scale = dialog.locator('.game-start-settings__scale')
    expect(await scale.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    expect((await scale.boundingBox())!.height).toBeLessThan(24)
  }
})

test('最小の画面（1280×720）で、どの設定の組み合わせもスクロールしない', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  const expectFits = async () => {
    expect(await dialog.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0)
    await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeInViewport({ ratio: 1 })
  }
  for (const opponent of ['CPU', 'CPU どうし（観戦）']) {
    await dialog.getByRole('radio', { name: opponent, exact: true }).check()
    for (const mode of ['ストーリー', '自由対戦']) {
      await dialog.getByRole('radio', { name: mode }).check()
      await expectFits()
    }
  }
  // 駒落ちと、説明が 2 行になる持ち時間を足した、いちばん背が高い設定
  await dialog.getByRole('radio', { name: 'CPU', exact: true }).check()
  await dialog.getByLabel('手合割').selectOption('二枚落ち')
  await dialog.getByLabel('持ち時間').selectOption('3600')
  await dialog.getByLabel('秒読み').selectOption('60')
  await dialog.getByLabel('考慮時間').selectOption({ index: 3 })
  await dialog.getByLabel('計り方').selectOption('stopwatch')
  await expectFits()
})

const REPLAY_RECORD = {
  id: 'game_1',
  startedAt: '2026-12-26T01:00:00.000Z',
  endedAt: '2026-12-26T01:05:00.000Z',
  winner: 'sente',
  endReason: 'resign',
  elapsedSeconds: 300,
  senteSeconds: 150,
  goteSeconds: 150
}

/** 動いている駒の、動き始めの中心。止めて測る */
const startOfMove = (page: Page) =>
  page.locator('[data-arriving]').evaluate((el) => {
    for (const animation of el.getAnimations()) {
      animation.pause()
      animation.currentTime = 0
    }
    const { x, y, width, height } = el.getBoundingClientRect()
    return { x: x + width / 2, y: y + height / 2 }
  })

/** 履歴に 1 局を置き、再生の画面の 1 手前まで戻す */
async function openReplay(page: Page, moves: string[]) {
  await page.addInitScript(
    ([record]) => localStorage.setItem('shogi_game_history_v2', JSON.stringify([record])),
    [{ ...REPLAY_RECORD, moves, totalMoves: moves.length }]
  )
  await page.goto('/')
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await page.getByRole('button', { name: /を再生$/ }).click()
  await page.getByRole('button', { name: '1手戻る' }).click()
}

const centerOf = async (locator: Locator) => {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('再生で 1 手進めると、盤上の駒は元のマスから動く', async ({ page }) => {
  await openReplay(page, ['7776'])
  const replay = page.getByRole('dialog', { name: '対局の再生' })
  const from = await centerOf(replay.getByRole('button', { name: '７七 先手の歩' }))
  await replay.getByRole('button', { name: '1手進む' }).click()
  const start = await startOfMove(page)
  expect(start.x).toBeCloseTo(from.x, 0)
  expect(start.y).toBeCloseTo(from.y, 0)
})

test('再生で打った駒は、駒台のその駒の枠から動く', async ({ page }) => {
  await openReplay(page, ['7776', '3334', '8822+', '3122', 'bishop*55'])
  const replay = page.getByRole('dialog', { name: '対局の再生' })
  const from = await centerOf(
    replay.getByRole('region', { name: '先手の持ち駒' }).getByRole('button', { name: '角 1枚' })
  )
  await replay.getByRole('button', { name: '1手進む' }).click()
  const start = await startOfMove(page)
  expect(Math.abs(start.x - from.x)).toBeLessThan(2)
  expect(Math.abs(start.y - from.y)).toBeLessThan(2)
})

for (const animates of [true, false]) {
  test(`CPU の手が動く設定: ${animates}`, async ({ page }) => {
    // 動いた駒が一度でも出たかを、画面の側で覚えておく
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const piece = document.querySelector('.app__board [data-arriving]')
        // 同じ値でも書き込むとまた呼ばれるので、一度だけ書く
        if (piece && !document.documentElement.dataset.moved)
          document.documentElement.dataset.moved = piece.getAttribute('data-owner')!
      }).observe(document, { subtree: true, childList: true, attributes: true })
    })
    await beatMembers(page)
    await page.goto('/')
    await page.getByRole('button', { name: 'キャンセル' }).click()
    if (!animates) await page.getByRole('button', { name: '駒の動き' }).click()
    await startCpuGame(page, '後手')
    await expect(kifu(page)).toHaveCount(1)
    await expect(page.locator('[data-arriving]')).toHaveCount(0)
    expect(await page.locator('html').getAttribute('data-moved')).toBe(animates ? 'sente' : null)
  })
}

test('観戦: CPU どうしが指し、一時停止して 1 手ずつ進められる。終えても履歴に残らない', async ({
  page
}) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU どうし（観戦）' }).check()
  await dialog.getByRole('radio', { name: '速い（0.7 秒）' }).check()
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(cells(page).first()).toHaveAccessibleName(/^９一/)
  await expect(kifu(page).nth(1)).toBeVisible()

  await page.getByRole('button', { name: '一時停止' }).click()
  const count = await kifu(page).count()
  await page.getByRole('button', { name: '1手進める' }).click()
  await expect(kifu(page)).toHaveCount(count + 1)

  await page.getByRole('button', { name: '観戦を終える' }).click()
  await page.getByRole('button', { name: 'キャンセル' }).click()
  await expect(page.getByRole('region', { name: '対局履歴' }).getByText('0局')).toBeVisible()
})

test('最小の画面（1280×720）でも、観戦の設定と操作が画面に収まる', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.goto('/')
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('radio', { name: 'CPU どうし（観戦）' }).check()
  await expect(dialog.getByRole('button', { name: '対局を始める' })).toBeInViewport({ ratio: 1 })
  await expect(dialog.getByRole('heading', { name: '対局を始めますか？' })).toBeInViewport({
    ratio: 1
  })
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(page.getByRole('group', { name: '観戦の操作' })).toBeInViewport({ ratio: 1 })
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - document.documentElement.clientHeight
    )
  ).toBeLessThanOrEqual(0)
})

test('始めの名乗りの帯が出ていても盤を押せて、帯は消える', async ({ page }) => {
  await startCpuGame(page, '先手')
  const band = page.getByTestId('cpu-cut-in')
  await expect(band).toContainText('キツネのギンタだ！')
  await page.getByRole('button', { name: '５七 先手の歩' }).click()
  await page.getByRole('button', { name: '５六', exact: true }).click()
  await expect(kifu(page).first()).toContainText('５六歩')
  await expect(band).toHaveCount(0)
})

test('スマホ幅でも、相手のひとことがある結果のダイアログのボタンが画面に収まる', async ({
  page
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await startCpuGame(page, '先手')
  await page.getByRole('button', { name: '投了' }).click()
  await page.getByRole('button', { name: '投了する' }).click()
  const dialog = page.getByRole('dialog', { name: 'CPU の勝ち' })
  await expect(dialog).toContainText('ギンタ「')
  for (const name of ['盤面を見る', '新しい対局を始める']) {
    await expect(dialog.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  }
})

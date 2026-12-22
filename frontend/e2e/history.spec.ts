/**
 * 対局履歴と統計の E2E テスト。
 */
import { expect, test, type Page } from '@playwright/test'
import type { GameRecord } from '../src/domain/record/types'
import { HISTORY_KEY, move, startGame } from './helpers'

const LEGACY_KEY = 'shogi_game_history'
const EMPTY_TEXT = 'まだ対局の記録がありません'

/** 新しい順で index 番目の記録。開始時刻は日本時間の 2026年12月(28 - index)日 20:00 */
function record(index: number, overrides: Partial<GameRecord> = {}): GameRecord {
  const start = Date.UTC(2026, 11, 28 - index, 11, 0, 0)
  return {
    id: `e2e_${index}`,
    startedAt: new Date(start).toISOString(),
    endedAt: new Date(start + 600_000).toISOString(),
    winner: 'sente',
    endReason: 'resign',
    totalMoves: 10 + index,
    elapsedSeconds: 600,
    senteSeconds: 300,
    goteSeconds: 300,
    ...overrides
  }
}

const records = (count: number): GameRecord[] => Array.from({ length: count }, (_, i) => record(i))

/**
 * 最初の読み込みの前にだけ localStorage を用意してアプリを開く
 * （再読み込みでは入れ直さないので、削除などの結果が残るかを確かめられる）
 */
async function openWith(page: Page, entries: Record<string, string>): Promise<void> {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('e2e-seeded')) return
    sessionStorage.setItem('e2e-seeded', '1')
    localStorage.clear()
    for (const [key, value] of Object.entries(data)) localStorage.setItem(key, value)
  }, entries)
  await page.goto('/')
}

/** 記録を入れて開き、開始ダイアログを閉じる */
async function openWithRecords(page: Page, list: GameRecord[]): Promise<void> {
  await openWith(page, { [HISTORY_KEY]: JSON.stringify(list) })
  await closeStartDialog(page)
}

async function closeStartDialog(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog', { name: '対局を始めますか？' })
  await dialog.getByRole('button', { name: 'キャンセル' }).click()
  await expect(dialog).toBeHidden()
}

const panel = (page: Page) => page.getByRole('region', { name: '対局履歴' })
const rows = (page: Page) => panel(page).getByRole('listitem')

async function stored(page: Page, key = HISTORY_KEY): Promise<string | null> {
  return page.evaluate((k) => localStorage.getItem(k), key)
}

async function storedRecords(page: Page): Promise<GameRecord[]> {
  return JSON.parse((await stored(page)) ?? '[]') as GameRecord[]
}

async function resign(page: Page): Promise<void> {
  await page.getByRole('button', { name: '投了', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: '投了する' }).click()
}

test.describe('対局結果の保存', () => {
  test('投了で終えた対局が 1 件保存され、再読み込みしても残る', async ({ page }) => {
    await openWith(page, {})
    await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
    await startGame(page)
    await move(page, '７七', '７六')
    await resign(page)
    await page.getByRole('dialog').getByRole('button', { name: '盤面を見る' }).click()

    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText('先手の勝ち（投了）')
    await expect(rows(page).first()).toContainText('1手')
    const saved = await storedRecords(page)
    expect(saved).toHaveLength(1)
    expect(saved[0]).toMatchObject({ winner: 'sente', endReason: 'resign', totalMoves: 1 })

    await page.reload()
    await closeStartDialog(page)
    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText('先手の勝ち（投了）')
    expect(await storedRecords(page)).toEqual(saved)
  })

  test('続けて 2 局指すと、新しい順に 2 件並ぶ', async ({ page }) => {
    await openWith(page, {})
    await startGame(page)
    await resign(page)
    await page.getByRole('dialog').getByRole('button', { name: '新しい対局を始める' }).click()
    await startGame(page)
    await move(page, '７七', '７六')
    await resign(page)

    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).nth(0)).toContainText('先手の勝ち（投了）')
    await expect(rows(page).nth(1)).toContainText('後手の勝ち（投了）')
  })

  test('初めからやり直した対局は履歴に残らない', async ({ page }) => {
    await openWith(page, {})
    await startGame(page)
    await move(page, '７七', '７六')
    await page.getByRole('button', { name: '初めからやり直す' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'やり直す' }).click()

    await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
    expect(await storedRecords(page)).toEqual([])
  })
})

test.describe('統計', () => {
  // 先手 3 勝・後手 2 勝・引き分け 2 局。引き分けを分母から除くと先手の勝率は 60% になる
  const known: GameRecord[] = [
    record(0, {
      winner: 'sente',
      endReason: 'checkmate',
      totalMoves: 10,
      elapsedSeconds: 600
    }),
    record(1, {
      winner: 'sente',
      endReason: 'resign',
      totalMoves: 20,
      elapsedSeconds: 720
    }),
    record(2, {
      winner: 'sente',
      endReason: 'perpetualCheck',
      totalMoves: 30,
      elapsedSeconds: 480
    }),
    record(3, {
      winner: 'gote',
      endReason: 'checkmate',
      totalMoves: 40,
      elapsedSeconds: 900
    }),
    record(4, {
      winner: 'gote',
      endReason: 'resign',
      totalMoves: 50,
      elapsedSeconds: 300
    }),
    record(5, {
      winner: null,
      endReason: 'repetition',
      totalMoves: 60,
      elapsedSeconds: 660
    }),
    record(6, {
      winner: null,
      endReason: 'repetition',
      totalMoves: 71,
      elapsedSeconds: 540
    })
  ]

  test('9 項目の値が保存された記録と一致し、勝率の分母に引き分けを含む', async ({ page }) => {
    await openWithRecords(page, known)
    await expect(panel(page).getByRole('heading', { name: 'これまでの7局' })).toBeVisible()
    await expect(panel(page)).toContainText('7局')

    const stats = panel(page).locator('.history-panel__stat')
    await expect(stats).toHaveCount(9)
    const expected = [
      ['43%', '先手の勝率'],
      ['29%', '後手の勝率'],
      ['2局', '引き分け'],
      ['2局', '詰み'],
      ['2局', '投了'],
      ['1局', '連続王手'],
      ['0局', '時間切れ'],
      ['40手', '平均手数'],
      ['10分', '平均対局時間']
    ]
    for (const [i, [value, label]] of expected.entries()) {
      await expect(stats.nth(i).locator('.history-panel__stat-value')).toHaveText(value)
      await expect(stats.nth(i).locator('.history-panel__stat-label')).toHaveText(label)
    }
  })

  test('「統計を隠す」で畳み、「統計を表示」で戻せる', async ({ page }) => {
    await openWithRecords(page, known)
    const winRate = panel(page).getByText('先手の勝率')
    await expect(winRate).toBeVisible()

    await panel(page).getByRole('button', { name: '統計を隠す' }).click()
    await expect(winRate).toBeHidden()
    await expect(rows(page)).toHaveCount(7)

    await panel(page).getByRole('button', { name: '統計を表示' }).click()
    await expect(winRate).toBeVisible()
  })

  test('行の印と文言が先手・後手・引き分けで分かれる', async ({ page }) => {
    await openWithRecords(page, known)
    const expected = [
      [0, 'sente', '先手の勝ち（詰み）'],
      [2, 'sente', '先手の勝ち（連続王手の千日手）'],
      [4, 'gote', '後手の勝ち（投了）'],
      [5, 'draw', '引き分け（千日手）']
    ] as const
    for (const [index, winner, text] of expected) {
      const row = rows(page).nth(index)
      await expect(row.locator('.history-panel__mark')).toHaveAttribute('data-winner', winner)
      await expect(row).toContainText(text)
    }
    // 引き分けの印は塗りつぶさず枠線だけ
    const background = (index: number) =>
      rows(page)
        .nth(index)
        .locator('.history-panel__mark')
        .evaluate((el) => getComputedStyle(el).backgroundColor)
    const [sente, gote, draw] = [await background(0), await background(4), await background(5)]
    expect(draw).toBe('rgba(0, 0, 0, 0)')
    expect(sente).not.toBe(draw)
    expect(gote).not.toBe(draw)
    expect(sente).not.toBe(gote)
  })
})

test.describe('削除', () => {
  test('1 件の削除はキャンセルすると残り、「削除する」で消える', async ({ page }) => {
    await openWithRecords(page, records(3))
    const target = panel(page).getByRole('button', { name: '12月27日 20:00 の対局を削除' })
    const dialog = page.getByRole('dialog', { name: 'この対局を削除しますか？' })

    await target.click()
    await expect(dialog).toContainText(
      '12月27日 20:00 の対局（先手の勝ち・投了）を履歴から削除します'
    )
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await expect(dialog).toBeHidden()
    await expect(rows(page)).toHaveCount(3)

    await target.click()
    await dialog.getByRole('button', { name: '削除する' }).click()
    await expect(dialog).toBeHidden()
    await expect(rows(page)).toHaveCount(2)
    await expect(target).toHaveCount(0)
    expect((await storedRecords(page)).map((r) => r.id)).toEqual(['e2e_0', 'e2e_2'])

    await page.reload()
    await closeStartDialog(page)
    await expect(rows(page)).toHaveCount(2)
  })

  test('すべて削除は件数を示して確認し、実行すると空の表示になる', async ({ page }) => {
    await openWithRecords(page, records(12))
    const clearButton = panel(page).getByRole('button', { name: '履歴をすべて削除' })
    const dialog = page.getByRole('dialog', { name: '対局履歴をすべて削除しますか？' })

    await clearButton.click()
    await expect(dialog).toContainText('12局の記録と統計がすべて消えます。元に戻せません。')
    await dialog.getByRole('button', { name: 'キャンセル' }).click()
    await expect(dialog).toBeHidden()
    await expect(rows(page)).toHaveCount(10)
    expect(await storedRecords(page)).toHaveLength(12)

    await clearButton.click()
    await dialog.getByRole('button', { name: 'すべて削除する' }).click()
    await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
    await expect(rows(page)).toHaveCount(0)
    await expect(clearButton).toHaveCount(0)
    await expect(panel(page).locator('.history-panel__stats')).toHaveCount(0)

    await page.reload()
    await closeStartDialog(page)
    await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
  })
})

test.describe('ページ送り', () => {
  test('12 件は 2 ページに分かれ、端ではボタンが無効になる', async ({ page }) => {
    await openWithRecords(page, records(12))
    const previous = panel(page).getByRole('button', { name: '前へ' })
    const next = panel(page).getByRole('button', { name: '次へ' })

    await expect(panel(page)).toContainText('1 / 2 ページ')
    await expect(rows(page)).toHaveCount(10)
    await expect(previous).toBeDisabled()
    await expect(next).toBeEnabled()

    await next.click()
    await expect(panel(page)).toContainText('2 / 2 ページ')
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).first()).toContainText('12月18日 20:00')
    await expect(previous).toBeEnabled()
    await expect(next).toBeDisabled()

    await previous.click()
    await expect(panel(page)).toContainText('1 / 2 ページ')
    await expect(rows(page).first()).toContainText('12月28日 20:00')
  })

  test('10 件ちょうどではページ送りを出さない', async ({ page }) => {
    await openWithRecords(page, records(10))
    await expect(rows(page)).toHaveCount(10)
    await expect(panel(page).getByRole('button', { name: '次へ' })).toHaveCount(0)
  })

  test('2 ページ目が空になる削除をすると 1 ページ目に戻る', async ({ page }) => {
    await openWithRecords(page, records(11))
    await panel(page).getByRole('button', { name: '次へ' }).click()
    await rows(page).first().getByRole('button').click()
    await page.getByRole('dialog').getByRole('button', { name: '削除する' }).click()

    await expect(rows(page)).toHaveCount(10)
    await expect(panel(page).getByRole('button', { name: '前へ' })).toHaveCount(0)
  })
})

test.describe('旧 Vue 版の履歴の引き継ぎ', () => {
  const legacyRecord = {
    id: 'legacy_1',
    startTime: '2026-11-03T01:30:00.000Z',
    endTime: '2026-11-03T01:40:00.000Z',
    winner: 'gote',
    gameEndReason: 'checkmate',
    totalMoves: 42,
    gameElapsedTime: 600,
    senteTotalTime: 320,
    goteTotalTime: 280
  }

  test('旧キーだけがあれば新しい形に変換して表示し、旧キーも残す', async ({ page }) => {
    const legacy = JSON.stringify([
      legacyRecord,
      null,
      'こわれた要素',
      { id: 'broken' },
      { ...legacyRecord, id: 'bad_reason', gameEndReason: 'unknown' },
      { ...legacyRecord, id: 'bad_moves', totalMoves: '42' }
    ])
    await openWith(page, { [LEGACY_KEY]: legacy })
    await closeStartDialog(page)

    await expect(rows(page)).toHaveCount(1)
    await expect(rows(page).first()).toContainText('後手の勝ち（詰み）')
    await expect(rows(page).first()).toContainText('11月3日 10:30')
    await expect(rows(page).first()).toContainText('42手')
    expect(await storedRecords(page)).toEqual([
      {
        id: 'legacy_1',
        startedAt: legacyRecord.startTime,
        endedAt: legacyRecord.endTime,
        winner: 'gote',
        endReason: 'checkmate',
        totalMoves: 42,
        elapsedSeconds: 600,
        senteSeconds: 320,
        goteSeconds: 280
      }
    ])
    expect(await stored(page, LEGACY_KEY)).toBe(legacy)
  })

  test('新しいキーがあれば引き継がない', async ({ page }) => {
    await openWith(page, {
      [HISTORY_KEY]: '[]',
      [LEGACY_KEY]: JSON.stringify([legacyRecord])
    })
    await closeStartDialog(page)

    await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
    expect(await storedRecords(page)).toEqual([])
  })
})

test.describe('壊れた保存データ', () => {
  const cases = [
    ['JSON として読めない文字列', { [HISTORY_KEY]: '{こわれた' }],
    ['配列でない JSON', { [HISTORY_KEY]: '{"a":1}' }],
    ['null', { [HISTORY_KEY]: 'null' }],
    ['壊れた旧キー', { [LEGACY_KEY]: '[{' }]
  ] as const

  for (const [name, entries] of cases) {
    test(`${name}でも画面が壊れず、次の対局を保存できる`, async ({ page }) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      await openWith(page, entries)

      await expect(panel(page).getByText(EMPTY_TEXT)).toBeVisible()
      await startGame(page)
      await resign(page)
      await expect(rows(page)).toHaveCount(1)
      expect(await storedRecords(page)).toHaveLength(1)
      expect(errors).toEqual([])
    })
  }

  test('壊れた要素が混じっていても、正しい記録だけを表示する', async ({ page }) => {
    await openWith(page, {
      [HISTORY_KEY]: JSON.stringify([
        null,
        record(0),
        { id: 'broken' },
        { ...record(1), winner: null }
      ])
    })
    await closeStartDialog(page)
    await expect(rows(page)).toHaveCount(1)
    await expect(panel(page).getByRole('heading', { name: 'これまでの1局' })).toBeVisible()
  })
})

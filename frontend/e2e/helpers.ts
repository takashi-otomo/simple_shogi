/**
 * E2E テストの共通ヘルパー。マスは「７六」のような全角数字＋漢数字で指定する。
 * 盤のマスのアクセシブル名は「７六」（空き）または「７六 先手の歩」（駒あり）。
 */
import { expect, type Locator, type Page } from '@playwright/test'

export const HISTORY_KEY = 'shogi_game_history_v2'

/** 盤のマス（駒の有無にかかわらず） */
export function cell(page: Page, square: string): Locator {
  return page.locator('.board').getByRole('button', { name: new RegExp(`^${square}( |$)`) })
}

/** 駒台の持ち駒（例: hand(page, 'sente', '角')） */
export function hand(page: Page, owner: 'sente' | 'gote', char: string): Locator {
  const name = owner === 'sente' ? '先手の持ち駒' : '後手の持ち駒'
  return page
    .getByRole('region', { name })
    .getByRole('button', { name: new RegExp(`^${char} \\d+枚$`) })
}

/** マスの表示状態（empty / piece / hint / capture / selected / check） */
export async function cellState(page: Page, square: string): Promise<string | null> {
  return cell(page, square).getAttribute('data-state')
}

/** 移動先・打ち先として示されているマスの名前の一覧 */
export async function hintedSquares(page: Page): Promise<string[]> {
  const cells = page.locator('.board-cell[data-state="hint"], .board-cell[data-state="capture"]')
  const names = await cells.evaluateAll((els) =>
    els.map((el) => el.getAttribute('aria-label') ?? '')
  )
  return names.map((name) => name.split(' ')[0]).sort()
}

/** 何も保存されていない状態でアプリを開く */
export async function openFresh(page: Page, path = '/'): Promise<void> {
  await page.goto(path)
  await page.evaluate(() => localStorage.clear())
  await page.goto(path)
}

type Mode = 'ストーリー' | '対 CPU 戦' | '対人戦' | '観戦' | '詰将棋'

/** 遊び方を選ぶ画面 */
export const modePicker = (page: Page) => page.getByRole('dialog', { name: '遊び方を選ぶ' })

/** 遊び方を選び、その設定の画面を返す */
export async function pickMode(page: Page, mode: Mode): Promise<Locator> {
  await modePicker(page)
    .getByRole('button', { name: new RegExp(`^${mode}`) })
    .click()
  return page.getByRole('dialog', { name: mode, exact: true })
}

/** ヘッダーのモード名から、詰将棋に切り替える。対局中なら、終えることを確かめる */
export async function switchToTsume(page: Page): Promise<void> {
  const resign = page.getByRole('button', { name: '投了', exact: true })
  const playing = (await resign.isVisible()) && (await resign.isEnabled())
  await page.getByRole('button', { name: /^モード: / }).click()
  await pickMode(page, '詰将棋')
  if (playing) await page.getByRole('button', { name: '終了して切り替える' }).click()
}

/** 対局を始める。遊び方を選んでいなければ、対人戦にする */
export async function startGame(page: Page): Promise<void> {
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  if (await modePicker(page).isVisible()) await pickMode(page, '対人戦')
  await dialog.getByRole('button', { name: '対局を始める' }).click()
  await expect(dialog).toBeHidden()
}

/** 盤上の駒を動かす（成りの確認が出たら promote で選ぶ） */
export async function move(page: Page, from: string, to: string, promote?: boolean): Promise<void> {
  await cell(page, from).click()
  await cell(page, to).click()
  if (promote !== undefined) {
    const dialog = page.getByRole('dialog', { name: '成りますか？' })
    await dialog.getByRole('button', { name: promote ? '成る' : '成らない', exact: true }).click()
    await expect(dialog).toBeHidden()
  }
}

/** 持ち駒を打つ */
export async function drop(
  page: Page,
  owner: 'sente' | 'gote',
  char: string,
  to: string
): Promise<void> {
  await hand(page, owner, char).click()
  await cell(page, to).click()
}

/** 棋譜の表記の一覧 */
export async function kifu(page: Page): Promise<string[]> {
  const items = page.getByRole('list', { name: '棋譜' }).getByRole('listitem')
  return (await items.allInnerTexts()).map((text) => text.replace(/^\s*\d+\s*/, '').trim())
}

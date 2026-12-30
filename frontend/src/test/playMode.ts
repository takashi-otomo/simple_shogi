/** 画面のテストで、遊び方を選んで設定の画面へ進む */
import { screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { PLAY_MODE_NAMES } from '../presentation/playModeText'

type Mode = keyof typeof PLAY_MODE_NAMES

/** 開いている「遊び方を選ぶ」画面で選ぶ */
export const pickMode = (mode: Mode, user: UserEvent = userEvent.setup()) =>
  user.click(
    within(screen.getByRole('dialog', { name: '遊び方を選ぶ' })).getByRole('button', {
      name: new RegExp(`^${PLAY_MODE_NAMES[mode]}`)
    })
  )

/** ヘッダーのモード名から、遊び方を選び直す */
export async function switchMode(mode: Mode, user: UserEvent = userEvent.setup()) {
  await user.click(screen.getByRole('button', { name: /^モード: / }))
  await pickMode(mode, user)
}

/** 選んだ遊び方の設定の画面 */
export const setupDialog = (mode: Mode) =>
  screen.getByRole('dialog', { name: PLAY_MODE_NAMES[mode] })

/** 遊び方を選び、いまの設定のまま始める */
export async function startMode(mode: Mode, user: UserEvent = userEvent.setup()) {
  await pickMode(mode, user)
  await user.click(within(setupDialog(mode)).getByRole('button', { name: /^(対局|観戦)を始める$/ }))
}

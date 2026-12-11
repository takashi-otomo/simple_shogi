import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { GameResultDialog, type GameResultDialogProps } from './GameResultDialog'

function renderDialog(overrides: Partial<GameResultDialogProps> = {}) {
  const props: GameResultDialogProps = {
    open: true,
    winner: 'sente',
    endReason: 'checkmate',
    totalMoves: 87,
    elapsedSeconds: 2385,
    senteSeconds: 1258,
    goteSeconds: 1127,
    onViewBoard: vi.fn(),
    onNewGame: vi.fn(),
    ...overrides
  }
  render(<GameResultDialog {...props} />)
  return props
}

const button = (name: string) => screen.getByRole('button', { name })

describe('GameResultDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog({ open: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it.each([
    ['sente', 'checkmate', '先手の勝ち', '後手の王が詰みました。'],
    ['gote', 'checkmate', '後手の勝ち', '先手の王が詰みました。'],
    ['sente', 'resign', '先手の勝ち', '後手が投了しました。'],
    ['gote', 'resign', '後手の勝ち', '先手が投了しました。']
  ] as const)('%s・%s のタイトルと本文', (winner, endReason, title, body) => {
    renderDialog({ winner, endReason })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toHaveTextContent(`${body}結果を対局履歴に保存しました。`)
  })

  it('千日手は引き分けとして表示する', () => {
    renderDialog({ winner: null, endReason: 'repetition' })
    const dialog = screen.getByRole('dialog', { name: '引き分け' })
    expect(dialog).toHaveTextContent(
      '同じ局面が4回現れたため、千日手で引き分けになりました。結果を対局履歴に保存しました。'
    )
  })

  it.each([
    ['sente', '先手の勝ち', '後手'],
    ['gote', '後手の勝ち', '先手']
  ] as const)('連続王手の千日手は %s の勝ちとして表示する', (winner, title, loser) => {
    renderDialog({ winner, endReason: 'perpetualCheck' })
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toHaveTextContent(
      `${loser}が連続王手の千日手を指したため、反則負けになりました。結果を対局履歴に保存しました。`
    )
  })

  it.each([
    ['87手', '手数'],
    ['39分45秒', '対局時間'],
    ['20:58', '先手の使用時間'],
    ['18:47', '後手の使用時間']
  ])('統計 %s（%s）を表示する', (value, label) => {
    renderDialog()
    expect(screen.getByText(value)).toBeInTheDocument()
    expect(screen.getByText(label)).toBeInTheDocument()
  })

  it('開いたら「新しい対局を始める」にフォーカスする', () => {
    renderDialog()
    expect(button('新しい対局を始める')).toHaveFocus()
  })

  it('「盤面を見る」で onViewBoard を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('盤面を見る'))
    expect(props.onViewBoard).toHaveBeenCalledTimes(1)
    expect(props.onNewGame).not.toHaveBeenCalled()
  })

  it('「新しい対局を始める」で onNewGame を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('新しい対局を始める'))
    expect(props.onNewGame).toHaveBeenCalledTimes(1)
    expect(props.onViewBoard).not.toHaveBeenCalled()
  })

  it('Esc で onViewBoard を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.keyboard('{Escape}')
    expect(props.onViewBoard).toHaveBeenCalledTimes(1)
    expect(props.onNewGame).not.toHaveBeenCalled()
  })
})

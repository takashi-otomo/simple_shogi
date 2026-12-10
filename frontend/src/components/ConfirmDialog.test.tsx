import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog'

function renderDialog(overrides: Partial<ConfirmDialogProps> = {}) {
  const props: ConfirmDialogProps = {
    open: true,
    title: '局面をリセットしますか？',
    message: 'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。',
    confirmLabel: 'リセットする',
    onConfirm: vi.fn(),
    onCancel: vi.fn(),
    ...overrides
  }
  render(<ConfirmDialog {...props} />)
  return props
}

const button = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog({ open: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('タイトル・本文・ボタンを表示する（キャンセルの文言は既定）', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog', { name: '局面をリセットしますか？' })
    expect(dialog).toHaveTextContent(
      'いまの局面と棋譜は消え、初期配置に戻ります。この対局は履歴に残りません。'
    )
    expect(button('キャンセル')).toBeInTheDocument()
    expect(button('リセットする')).toBeInTheDocument()
  })

  it('cancelLabel を指定できる', () => {
    renderDialog({ confirmLabel: '投了する', cancelLabel: '対局を続ける' })
    expect(button('対局を続ける')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'キャンセル' })).not.toBeInTheDocument()
  })

  it('danger でなければ確定ボタンは primary', () => {
    renderDialog()
    expect(button('リセットする')).toHaveAttribute('data-kind', 'primary')
  })

  it('danger なら確定ボタンは danger', () => {
    renderDialog({ danger: true })
    expect(button('リセットする')).toHaveAttribute('data-kind', 'danger')
  })

  it('danger でなければ確定ボタンにフォーカスする', () => {
    renderDialog()
    expect(button('リセットする')).toHaveFocus()
  })

  it('danger なら誤操作を防ぐためキャンセルにフォーカスする', () => {
    renderDialog({ danger: true })
    expect(button('キャンセル')).toHaveFocus()
  })

  it('確定ボタンで onConfirm だけを呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('リセットする'))
    expect(props.onConfirm).toHaveBeenCalledTimes(1)
    expect(props.onCancel).not.toHaveBeenCalled()
  })

  it('キャンセルで onCancel だけを呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.click(button('キャンセル'))
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(props.onConfirm).not.toHaveBeenCalled()
  })

  it('Esc で onCancel を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderDialog()
    await user.keyboard('{Escape}')
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(props.onConfirm).not.toHaveBeenCalled()
  })
})

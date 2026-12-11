import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { GameStartDialog } from './GameStartDialog'

function renderDialog(open = true) {
  const onStart = vi.fn()
  const onCancel = vi.fn()
  render(<GameStartDialog open={open} onStart={onStart} onCancel={onCancel} />)
  return { onStart, onCancel }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('GameStartDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog(false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('タイトルと本文を表示する', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog', { name: '対局を始めますか？' })
    expect(dialog).toHaveTextContent(
      '先手（手前側）から指します。「対局を始める」を押すと時計が動き出します。'
    )
  })

  it.each([
    '▲ 先手',
    '手前側。最初に指します',
    '△ 後手',
    '奥側',
    '時間',
    '持ち時間はなく、使った時間を記録します'
  ])('説明の「%s」を表示する', (text) => {
    renderDialog()
    expect(screen.getByRole('dialog')).toHaveTextContent(text)
  })

  it('キャンセルと対局を始めるボタンがあり、対局を始めるにフォーカスする', () => {
    renderDialog()
    expect(button('キャンセル')).toBeInTheDocument()
    expect(button('対局を始める')).toHaveFocus()
  })

  it('「対局を始める」で onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.click(button('対局を始める'))
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('「キャンセル」で onCancel を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.click(button('キャンセル'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Enter で onStart を 1 回だけ呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('ボタン以外にフォーカスがあるときの Enter でも onStart を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    button('対局を始める').blur()
    await user.keyboard('{Enter}')
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('キャンセルにフォーカスがあるときの Enter は onCancel だけを呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    button('キャンセル').focus()
    await user.keyboard('{Enter}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })

  it('Esc で onCancel を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onStart, onCancel } = renderDialog()
    await user.keyboard('{Escape}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onStart).not.toHaveBeenCalled()
  })
})

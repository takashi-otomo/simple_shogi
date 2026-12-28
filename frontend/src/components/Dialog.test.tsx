import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, type DialogProps } from './Dialog'

const actions = (
  <>
    <button type="button">戻る</button>
    <button type="button">進む</button>
  </>
)

function makeProps(overrides: Partial<DialogProps> = {}): DialogProps {
  return { open: true, title: '確認です', actions, onClose: vi.fn(), ...overrides }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('Dialog', () => {
  it('open=false なら何も描画しない', () => {
    const { container } = render(<Dialog {...makeProps({ open: false })} />)
    expect(container).toBeEmptyDOMElement()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('role=dialog、aria-modal で、タイトルがアクセシブル名になる', () => {
    render(<Dialog {...makeProps()} />)
    const dialog = screen.getByRole('dialog', { name: '確認です' })
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAttribute('aria-labelledby')
  })

  it('message と children と actions を表示する', () => {
    render(
      <Dialog {...makeProps({ message: '本文です' })}>
        <p>追加の内容</p>
      </Dialog>
    )
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('本文です')
    expect(dialog).toHaveTextContent('追加の内容')
    expect(dialog).toContainElement(button('戻る'))
    expect(dialog).toContainElement(button('進む'))
  })

  it('開いたら既定で actions の最後のボタンにフォーカスする', () => {
    render(<Dialog {...makeProps()} />)
    expect(button('進む')).toHaveFocus()
  })

  it('initialFocus=first なら children ではなく actions の最初のボタンにフォーカスする', () => {
    render(
      <Dialog {...makeProps({ initialFocus: 'first' })}>
        <button type="button">本文内のボタン</button>
      </Dialog>
    )
    expect(button('戻る')).toHaveFocus()
  })

  it('open が false から true になったときもフォーカスする', () => {
    const { rerender } = render(<Dialog {...makeProps({ open: false })} />)
    rerender(<Dialog {...makeProps()} />)
    expect(button('進む')).toHaveFocus()
  })

  it('Esc で onClose を 1 回呼ぶ', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Dialog {...makeProps({ onClose })} />)
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('onClose がなければ Esc を押しても開いたまま', async () => {
    const user = userEvent.setup()
    render(<Dialog {...makeProps({ onClose: undefined })} />)
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('Tab はダイアログ内を循環する', async () => {
    const user = userEvent.setup()
    render(
      <>
        <button type="button">外側の前</button>
        <Dialog {...makeProps()} />
        <button type="button">外側の後</button>
      </>
    )
    expect(button('進む')).toHaveFocus()
    await user.tab()
    expect(button('戻る')).toHaveFocus()
    await user.tab()
    expect(button('進む')).toHaveFocus()
  })

  it('Shift+Tab はダイアログ内を循環する', async () => {
    const user = userEvent.setup()
    render(
      <>
        <button type="button">外側の前</button>
        <Dialog {...makeProps()} />
        <button type="button">外側の後</button>
      </>
    )
    await user.tab({ shift: true })
    expect(button('戻る')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('進む')).toHaveFocus()
  })

  it('先頭がラジオボタンの組なら、選ばれている 1 つだけを循環に含める', async () => {
    const user = userEvent.setup()
    render(
      <>
        <button type="button">外側の前</button>
        <Dialog {...makeProps()}>
          <input type="radio" name="opponent" aria-label="人" />
          <input type="radio" name="opponent" aria-label="CPU" defaultChecked />
        </Dialog>
        <button type="button">外側の後</button>
      </>
    )
    const checked = screen.getByRole('radio', { name: 'CPU' })
    await user.tab()
    expect(checked).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('進む')).toHaveFocus()
  })

  it('children 内のボタンも循環に含める', async () => {
    const user = userEvent.setup()
    render(
      <Dialog {...makeProps()}>
        <button type="button">本文内のボタン</button>
      </Dialog>
    )
    await user.tab()
    expect(button('本文内のボタン')).toHaveFocus()
    await user.tab({ shift: true })
    expect(button('進む')).toHaveFocus()
  })

  it('closeOnBackdrop でも、中で押し始めて背景で離したときは閉じない', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Dialog {...makeProps({ onClose, closeOnBackdrop: true })} />)
    const dialog = screen.getByRole('dialog')
    const scrim = dialog.parentElement as HTMLElement
    // 本文の文字をなぞって選び、外で離したときと同じ順。click は共通の親（背景）に届く
    await user.pointer([
      { keys: '[MouseLeft>]', target: dialog },
      { keys: '[/MouseLeft]', target: scrim }
    ])
    fireEvent.click(scrim)
    expect(onClose).not.toHaveBeenCalled()
    await user.click(scrim)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('背景をクリックしても閉じない', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Dialog {...makeProps({ onClose })} />)
    const scrim = screen.getByRole('dialog').parentElement as HTMLElement
    await user.click(scrim)
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})

describe('Dialog を重ねたとき', () => {
  it('Esc は、手前のダイアログだけを閉じる', async () => {
    const back = vi.fn()
    const front = vi.fn()
    render(
      <>
        <Dialog open title="後ろ" actions={<button>閉じる</button>} onClose={back} />
        <Dialog open title="手前" actions={<button>やめる</button>} onClose={front} />
      </>
    )
    await userEvent.keyboard('{Escape}')
    expect(front).toHaveBeenCalledOnce()
    expect(back).not.toHaveBeenCalled()
  })

  it('指定しなければ、後ろを押しても閉じない', async () => {
    const close = vi.fn()
    const { container } = render(
      <Dialog open title="確認" actions={<button>閉じる</button>} onClose={close} />
    )
    await userEvent.click(container.querySelector('.dialog-scrim')!)
    expect(close).not.toHaveBeenCalled()
  })
})

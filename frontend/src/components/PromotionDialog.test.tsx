import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Piece, Player, Square } from '../domain/shogi/types'
import { sq } from '../test/fixtures'
import { PromotionDialog } from './PromotionDialog'

const piece = (type: Piece['type'], owner: Player = 'sente'): Piece => ({
  type,
  owner,
  promoted: false
})

function renderDialog(target: Piece = piece('bishop'), to: Square = sq('２二'), open = true) {
  const onChoose = vi.fn()
  render(<PromotionDialog open={open} piece={target} to={to} onChoose={onChoose} />)
  return { onChoose }
}

const button = (name: string) => screen.getByRole('button', { name })

describe('PromotionDialog', () => {
  it('open=false なら表示しない', () => {
    renderDialog(piece('bishop'), sq('２二'), false)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('タイトルと本文を表示する', () => {
    renderDialog()
    const dialog = screen.getByRole('dialog', { name: '成りますか？' })
    expect(dialog).toHaveTextContent('角が敵陣（２二）に入ります。成ると「馬」になります。')
  })

  it('選択肢「角のまま」「馬」を駒の絵と並べる', () => {
    renderDialog()
    expect(screen.getByText('角のまま')).toBeInTheDocument()
    expect(screen.getAllByText('馬', { exact: true }).length).toBeGreaterThan(0)
    expect(screen.getByRole('img', { name: '先手の角' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '先手の馬' })).toBeInTheDocument()
  })

  it.each([
    ['silver', '銀', '成銀', '３三'],
    ['pawn', '歩', 'と', '９三'],
    ['rook', '飛', '龍', '１一'],
    ['knight', '桂', '成桂', '８三'],
    ['lance', '香', '成香', '１二']
  ] as const)('%s: 「%sのまま」と「%s」を示す', (type, name, promoted, square) => {
    renderDialog(piece(type), sq(square))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent(
      `${name}が敵陣（${square}）に入ります。成ると「${promoted}」になります。`
    )
    expect(screen.getByText(`${name}のまま`)).toBeInTheDocument()
  })

  it('敵陣から出る移動では「敵陣から出ます」と書き、移動先を敵陣と呼ばない', () => {
    render(
      <PromotionDialog
        open
        piece={piece('bishop')}
        from={sq('１三')}
        to={sq('２四')}
        onChoose={vi.fn()}
      />
    )
    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('角が敵陣（１三）から出ます。成ると「馬」になります。')
    expect(dialog).not.toHaveTextContent('２四')
  })

  it('後手の駒が敵陣から出るときも同じ文言にする', () => {
    render(
      <PromotionDialog
        open
        piece={piece('silver', 'gote')}
        from={sq('５七')}
        to={sq('４六')}
        onChoose={vi.fn()}
      />
    )
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '銀が敵陣（５七）から出ます。成ると「成銀」になります。'
    )
  })

  it('後手の駒でも本文を表示する', () => {
    renderDialog(piece('bishop', 'gote'), sq('８八'))
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '角が敵陣（８八）に入ります。成ると「馬」になります。'
    )
    expect(screen.getByRole('img', { name: '後手の馬' })).toBeInTheDocument()
  })

  it('ボタンは駒のカード 2 枚だけで、カードの中に駒の絵と「成らない」「成る」がある', () => {
    renderDialog()
    const [keep, promote, ...rest] = screen.getAllByRole('button')
    expect(rest).toEqual([])
    expect(keep).toBe(button('成らない'))
    expect(keep).toHaveTextContent('角のまま')
    expect(within(keep).getByRole('img', { name: '先手の角' })).toBeInTheDocument()
    expect(promote).toBe(button('成る'))
    expect(promote).toHaveTextContent('馬')
    expect(within(promote).getByRole('img', { name: '先手の馬' })).toBeInTheDocument()
  })

  it('駒の絵を押しても選べる', async () => {
    const user = userEvent.setup()
    const { onChoose } = renderDialog()
    await user.click(screen.getByRole('img', { name: '先手の角' }))
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('Tab で「成らない」に移り、Enter で選べる', async () => {
    const user = userEvent.setup()
    const { onChoose } = renderDialog()
    await user.tab()
    expect(button('成らない')).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('開いたら「成る」にフォーカスする', () => {
    renderDialog()
    expect(button('成る')).toHaveFocus()
  })

  it('「成る」で onChoose(true) を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onChoose } = renderDialog()
    await user.click(button('成る'))
    expect(onChoose).toHaveBeenCalledTimes(1)
    expect(onChoose).toHaveBeenCalledWith(true)
  })

  it('「成らない」で onChoose(false) を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onChoose } = renderDialog()
    await user.click(button('成らない'))
    expect(onChoose).toHaveBeenCalledTimes(1)
    expect(onChoose).toHaveBeenCalledWith(false)
  })

  it('Esc では閉じず、onChoose も呼ばない', async () => {
    const user = userEvent.setup()
    const { onChoose } = renderDialog()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onChoose).not.toHaveBeenCalled()
  })
})

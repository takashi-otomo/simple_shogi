import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { sq } from '../test/fixtures'
import type { Piece } from '../domain/shogi/types'
import { BoardCell, type BoardCellProps } from './BoardCell'

const sentePawn: Piece = { type: 'pawn', owner: 'sente', promoted: false }
const goteHorse: Piece = { type: 'bishop', owner: 'gote', promoted: true }

const renderCell = (props: Partial<BoardCellProps> = {}) => {
  const onClick = vi.fn()
  render(<BoardCell square={sq('76')} piece={null} highlight="none" onClick={onClick} {...props} />)
  return { onClick, button: screen.getByRole('button') }
}

describe('BoardCell', () => {
  it('空きマスのアクセシブル名は符号だけ', () => {
    const { button } = renderCell({ square: sq('55') })
    expect(button).toHaveAccessibleName('５五')
  })

  it('駒があるマスのアクセシブル名は「符号 駒」', () => {
    const { button } = renderCell({ piece: sentePawn })
    expect(button).toHaveAccessibleName('７六 先手の歩')
  })

  it('後手の成り駒もアクセシブル名に含める', () => {
    const { button } = renderCell({ square: sq('11'), piece: goteHorse })
    expect(button).toHaveAccessibleName('１一 後手の馬')
  })

  it('駒の字を表示する', () => {
    const { button } = renderCell({ piece: sentePawn })
    expect(button).toHaveTextContent('歩')
  })

  it.each<[string, Piece | null, BoardCellProps['highlight'], string]>([
    ['ハイライトなし・駒なし', null, 'none', 'empty'],
    ['ハイライトなし・駒あり', sentePawn, 'none', 'piece'],
    ['hint・駒なし', null, 'hint', 'hint'],
    ['hint・駒あり', goteHorse, 'hint', 'capture'],
    ['selected', sentePawn, 'selected', 'selected'],
    ['check', sentePawn, 'check', 'check']
  ])('%s は data-state が正しい', (_label, piece, highlight, state) => {
    const { button } = renderCell({ piece, highlight })
    expect(button).toHaveAttribute('data-state', state)
  })

  it.each<[string, Piece | null]>([
    ['空きマス', null],
    ['駒のあるマス', sentePawn]
  ])('%sをクリックすると onClick(square) を呼ぶ', async (_label, piece) => {
    const user = userEvent.setup()
    const { button, onClick } = renderCell({ piece })
    await user.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(onClick).toHaveBeenCalledWith(sq('76'))
  })

  it.each([
    ['to', '直前の手の行き先'],
    ['from', '直前の手の元のマス']
  ] as const)('直前の手の %s は、印の属性と説明を持つ（名前は変えない）', (lastMove, text) => {
    const { button } = renderCell({ piece: sentePawn, lastMove })
    expect(button).toHaveAttribute('data-last', lastMove)
    expect(button).toHaveAccessibleName('７六 先手の歩')
    expect(button).toHaveAccessibleDescription(text)
  })
})

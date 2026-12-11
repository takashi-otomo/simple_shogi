import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { hand } from '../test/fixtures'
import { Komadai, type KomadaiProps } from './Komadai'

const renderKomadai = (props: Partial<KomadaiProps> = {}) => {
  const onSelect = vi.fn()
  const owner = props.owner ?? 'sente'
  render(
    <Komadai
      owner={owner}
      hand={hand()}
      selectedType={null}
      selectable={true}
      onSelect={onSelect}
      {...props}
    />
  )
  const region = screen.getByRole('region', {
    name: owner === 'sente' ? '先手の持ち駒' : '後手の持ち駒'
  })
  return { onSelect, region }
}

describe('Komadai', () => {
  it('先手の駒台は「先手の持ち駒」の region', () => {
    const { region } = renderKomadai()
    expect(region).toBeInTheDocument()
  })

  it('後手の駒台は「後手の持ち駒」の region', () => {
    const { region } = renderKomadai({ owner: 'gote' })
    expect(region).toBeInTheDocument()
  })

  it('後手の持ち駒は盤上の後手の駒と同じく逆さ向き（data-owner=gote）で表示する', () => {
    const { region } = renderKomadai({ owner: 'gote', hand: hand({ pawn: 1, rook: 1 }) })
    const pieces = within(region).getAllByRole('img')
    expect(pieces).toHaveLength(2)
    for (const piece of pieces) expect(piece).toHaveAttribute('data-owner', 'gote')
  })

  it('先手の持ち駒は正位置（data-owner=sente）で表示する', () => {
    const { region } = renderKomadai({ owner: 'sente', hand: hand({ pawn: 1 }) })
    expect(within(region).getByRole('img')).toHaveAttribute('data-owner', 'sente')
  })

  it('1 枚もなければ「持ち駒はありません」を表示し、ボタンはない', () => {
    const { region } = renderKomadai()
    expect(within(region).getByText('持ち駒はありません')).toBeInTheDocument()
    expect(within(region).queryByRole('button')).not.toBeInTheDocument()
  })

  it('持ち駒があれば空の文言は表示しない', () => {
    renderKomadai({ hand: hand({ pawn: 1 }) })
    expect(screen.queryByText('持ち駒はありません')).not.toBeInTheDocument()
  })

  it('持っている駒だけを 飛 角 金 銀 桂 香 歩 の順に表示する', () => {
    const { region } = renderKomadai({
      hand: hand({ pawn: 1, lance: 1, knight: 1, silver: 1, gold: 1, bishop: 1, rook: 1 })
    })
    const buttons = within(region).getAllByRole('button')
    const names = ['飛', '角', '金', '銀', '桂', '香', '歩']
    expect(buttons).toHaveLength(names.length)
    names.forEach((n, i) => expect(buttons[i]).toHaveAccessibleName(`${n} 1枚`))
  })

  it('持っていない駒のボタンは出さない', () => {
    const { region } = renderKomadai({ hand: hand({ pawn: 2, bishop: 1 }) })
    const buttons = within(region).getAllByRole('button')
    expect(buttons).toHaveLength(2)
    expect(buttons[0]).toHaveAccessibleName('角 1枚')
    expect(buttons[1]).toHaveAccessibleName('歩 2枚')
  })

  it('2 枚以上なら枚数を表示する', () => {
    renderKomadai({ hand: hand({ pawn: 3 }) })
    expect(screen.getByRole('button', { name: '歩 3枚' })).toHaveTextContent('3')
  })

  it('1 枚なら枚数を表示しない', () => {
    renderKomadai({ hand: hand({ gold: 1 }) })
    const button = screen.getByRole('button', { name: '金 1枚' })
    expect(button).toHaveTextContent('金')
    expect(button).not.toHaveTextContent('1')
  })

  it('selectedType の駒だけ aria-pressed が true', () => {
    renderKomadai({ hand: hand({ bishop: 1, pawn: 2 }), selectedType: 'bishop' })
    expect(screen.getByRole('button', { name: '角 1枚' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '歩 2枚' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('selectable なら有効で、クリックすると onSelect(type) を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderKomadai({ hand: hand({ bishop: 1, pawn: 2 }) })
    const button = screen.getByRole('button', { name: '歩 2枚' })
    expect(button).toBeEnabled()
    await user.click(button)
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith('pawn')
  })

  it('selectable が false ならボタンは disabled で onSelect を呼ばない', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderKomadai({
      owner: 'gote',
      selectable: false,
      hand: hand({ rook: 1, silver: 2 })
    })
    const buttons = screen.getAllByRole('button')
    for (const button of buttons) {
      expect(button).toBeDisabled()
      await user.click(button)
    }
    expect(onSelect).not.toHaveBeenCalled()
  })
})

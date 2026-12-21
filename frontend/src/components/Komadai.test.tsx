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

  const NAMES = ['飛', '角', '金', '銀', '桂', '香', '歩']

  it('持ち駒がなくても 飛 角 金 銀 桂 香 歩 の 7 つの枠を固定の順に出す', () => {
    const { region } = renderKomadai()
    const buttons = within(region).getAllByRole('button')
    expect(buttons).toHaveLength(7)
    NAMES.forEach((n, i) => expect(buttons[i]).toHaveAccessibleName(`${n} 0枚`))
  })

  it('持っている駒の数が変わっても、枠の数と順は変わらない', () => {
    const { region } = renderKomadai({ hand: hand({ pawn: 2, bishop: 1 }) })
    const buttons = within(region).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual([
      '飛 0枚',
      '角 1枚',
      '金 0枚',
      '銀 0枚',
      '桂 0枚',
      '香 0枚',
      '歩 2枚'
    ])
  })

  it('各枠は駒の字と枚数（0 と 1 も）を出す', () => {
    renderKomadai({ hand: hand({ gold: 1, pawn: 3 }) })
    expect(screen.getByRole('button', { name: '金 1枚' })).toHaveTextContent('金1')
    expect(screen.getByRole('button', { name: '歩 3枚' })).toHaveTextContent('歩3')
    expect(screen.getByRole('button', { name: '飛 0枚' })).toHaveTextContent('飛0')
  })

  it('後手の持ち駒も、デザインどおり字を正立で出す（逆さの駒の画像は使わない）', () => {
    const { region } = renderKomadai({ owner: 'gote', hand: hand({ pawn: 1, rook: 1 }) })
    expect(within(region).queryAllByRole('img')).toHaveLength(0)
    expect(within(region).getByRole('button', { name: '飛 1枚' })).toHaveTextContent('飛1')
  })

  it('持っている枠だけに data-held を付ける', () => {
    const { region } = renderKomadai({ hand: hand({ bishop: 1 }) })
    const held = region.querySelectorAll('[data-held]')
    expect(held).toHaveLength(1)
    expect(held[0]).toHaveAccessibleName('角 1枚')
  })

  it('1 枚もなければ状態に「なし」を出す', () => {
    const { region } = renderKomadai()
    expect(within(region).getByText('なし')).toBeInTheDocument()
  })

  it('持ち駒があり、選んでいなければ状態の文字は出さない', () => {
    const { region } = renderKomadai({ hand: hand({ pawn: 1 }) })
    expect(within(region).queryByText('なし')).not.toBeInTheDocument()
    expect(within(region).queryByText('選択中')).not.toBeInTheDocument()
  })

  it('駒を選んでいれば状態に「選択中」を出す', () => {
    const { region } = renderKomadai({ hand: hand({ bishop: 1 }), selectedType: 'bishop' })
    expect(within(region).getByText('選択中')).toBeInTheDocument()
  })

  it('0 枚の枠は selectable でも押せない', async () => {
    const user = userEvent.setup()
    const { onSelect } = renderKomadai({ hand: hand({ pawn: 1 }) })
    const rook = screen.getByRole('button', { name: '飛 0枚' })
    expect(rook).toBeDisabled()
    await user.click(rook)
    expect(onSelect).not.toHaveBeenCalled()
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

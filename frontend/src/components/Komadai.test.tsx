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

  /** 枠の中の駒の数と、手前の駒の向き・字、添えた数字 */
  const look = (name: string) => {
    const slot = screen.getByRole('button', { name })
    const pieces = [...slot.querySelectorAll('.piece')]
    const front = pieces[pieces.length - 1]
    return {
      pieces: pieces.length,
      facing: front.getAttribute('data-facing'),
      text: `${front.textContent}${slot.querySelector('.komadai__count')?.textContent ?? ''}`
    }
  }

  it('駒の形で出し、2 枚からは後ろに重ねて（3 枚まで）数字も出す', () => {
    renderKomadai({ hand: hand({ gold: 1, silver: 2, knight: 3, pawn: 12 }) })
    expect(look('金 1枚')).toEqual({ pieces: 1, facing: 'up', text: '金' })
    expect(look('銀 2枚')).toEqual({ pieces: 2, facing: 'up', text: '銀2' })
    expect(look('桂 3枚')).toEqual({ pieces: 3, facing: 'up', text: '桂3' })
    expect(look('歩 12枚')).toEqual({ pieces: 3, facing: 'up', text: '歩12' })
  })

  it('0 枚の枠にも、駒を 1 つ薄く残す', () => {
    renderKomadai()
    expect(look('飛 0枚')).toEqual({ pieces: 1, facing: 'up', text: '飛' })
  })

  it('相手の持ち駒は、盤の駒と同じく逆向きにする。数字は逆さにしない', () => {
    renderKomadai({ owner: 'gote', hand: hand({ pawn: 2 }) })
    expect(look('歩 2枚')).toEqual({ pieces: 2, facing: 'down', text: '歩2' })
    const count = screen.getByRole('button', { name: '歩 2枚' }).querySelector('.komadai__count')
    expect(count?.closest('.piece')).toBeNull()
  })

  it('盤を逆にしたときは、後手の持ち駒が上を向く', () => {
    renderKomadai({ owner: 'gote', viewer: 'gote', hand: hand({ rook: 1 }) })
    expect(look('飛 1枚').facing).toBe('up')
  })

  it('駒の絵は読み上げず、枚数はボタンの名前で伝える', () => {
    const { region } = renderKomadai({ hand: hand({ pawn: 3 }) })
    expect(within(region).queryAllByRole('img')).toHaveLength(0)
  })

  it('運んでいる駒の分は、1 枚減らして見せる', () => {
    renderKomadai({ hand: hand({ pawn: 2, gold: 1 }), draggedType: 'pawn' })
    expect(look('歩 2枚')).toEqual({ pieces: 1, facing: 'up', text: '歩' })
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

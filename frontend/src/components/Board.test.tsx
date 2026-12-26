import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { INITIAL_ROWS, parseBoard, sq } from '../test/fixtures'
import { Board, type BoardProps } from './Board'

const renderBoard = (props: Partial<BoardProps> = {}) => {
  const onSquareClick = vi.fn()
  render(
    <Board
      board={parseBoard(INITIAL_ROWS)}
      selected={null}
      targets={[]}
      checkSquare={null}
      onSquareClick={onSquareClick}
      {...props}
    />
  )
  const grid = screen.getByRole('grid', { name: '将棋盤' })
  const cell = (name: string) => within(grid).getByRole('button', { name })
  return { onSquareClick, grid, cell }
}

const countState = (cells: HTMLElement[], state: string) =>
  cells.filter((c) => c.getAttribute('data-state') === state).length

const expectInOrder = (elements: HTMLElement[]) => {
  elements.slice(1).forEach((el, i) => {
    expect(elements[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
}

describe('Board', () => {
  it('名前が「将棋盤」の grid に 81 マスを表示する', () => {
    const { grid } = renderBoard()
    expect(within(grid).getAllByRole('button')).toHaveLength(81)
  })

  it('各マスは盤面の駒に対応する', () => {
    const { cell } = renderBoard()
    expect(cell('９一 後手の香')).toBeInTheDocument()
    expect(cell('８二 後手の飛')).toBeInTheDocument()
    expect(cell('７七 先手の歩')).toBeInTheDocument()
    expect(cell('８八 先手の角')).toBeInTheDocument()
    expect(cell('２八 先手の飛')).toBeInTheDocument()
    expect(cell('５九 先手の王')).toBeInTheDocument()
    expect(cell('５五')).toBeInTheDocument()
  })

  it('マスは段ごとに ９筋→１筋の順に並ぶ', () => {
    const { grid } = renderBoard()
    const cells = within(grid).getAllByRole('button')
    expect(cells[0]).toHaveAccessibleName('９一 後手の香')
    expect(cells[8]).toHaveAccessibleName('１一 後手の香')
    expect(cells[80]).toHaveAccessibleName('１九 先手の香')
  })

  it('筋のラベルを 9〜1 の順に表示する', () => {
    renderBoard()
    const labels = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) =>
      screen.getByText(new RegExp(`^[${n}${'１２３４５６７８９'[n - 1]}]$`))
    )
    expectInOrder(labels)
  })

  it('段のラベルを 一〜九 の順に表示する', () => {
    renderBoard()
    const labels = [...'一二三四五六七八九'].map((c) => screen.getByText(c, { exact: true }))
    expectInOrder(labels)
  })

  it('選択もハイライトもなければ empty と piece だけ', () => {
    const { grid } = renderBoard()
    const cells = within(grid).getAllByRole('button')
    expect(countState(cells, 'piece')).toBe(40)
    expect(countState(cells, 'empty')).toBe(41)
  })

  it('selected のマスと targets の空きマスを反映する', () => {
    const { grid, cell } = renderBoard({ selected: sq('77'), targets: [sq('76')] })
    expect(cell('７七 先手の歩')).toHaveAttribute('data-state', 'selected')
    expect(cell('７六')).toHaveAttribute('data-state', 'hint')
    const cells = within(grid).getAllByRole('button')
    expect(countState(cells, 'selected')).toBe(1)
    expect(countState(cells, 'hint')).toBe(1)
  })

  it('targets に駒があるマスは capture になる', () => {
    const { cell } = renderBoard({ selected: sq('88'), targets: [sq('33'), sq('55')] })
    expect(cell('３三 後手の歩')).toHaveAttribute('data-state', 'capture')
    expect(cell('５五')).toHaveAttribute('data-state', 'hint')
  })

  it('持ち駒の選択中（selected なし）でも targets を反映する', () => {
    const { grid, cell } = renderBoard({ targets: [sq('54'), sq('55')] })
    expect(cell('５四')).toHaveAttribute('data-state', 'hint')
    expect(cell('５五')).toHaveAttribute('data-state', 'hint')
    expect(countState(within(grid).getAllByRole('button'), 'selected')).toBe(0)
  })

  it('checkSquare のマスは check になる', () => {
    const { grid, cell } = renderBoard({ checkSquare: sq('59') })
    expect(cell('５九 先手の王')).toHaveAttribute('data-state', 'check')
    expect(countState(within(grid).getAllByRole('button'), 'check')).toBe(1)
  })

  it('マスをクリックすると onSquareClick(square) を呼ぶ', async () => {
    const user = userEvent.setup()
    const { cell, onSquareClick } = renderBoard()
    await user.click(cell('７七 先手の歩'))
    expect(onSquareClick).toHaveBeenLastCalledWith(sq('77'))
    await user.click(cell('５五'))
    expect(onSquareClick).toHaveBeenLastCalledWith(sq('55'))
    expect(onSquareClick).toHaveBeenCalledTimes(2)
  })

  describe('利きの表示', () => {
    const marks = (cell: HTMLElement) =>
      [...cell.querySelectorAll('[data-attack]')].map((el) => [
        el.getAttribute('data-attack'),
        el.textContent
      ])

    it('オフのときは何も足さない', () => {
      const { grid } = renderBoard()
      expect(grid.querySelectorAll('[data-attack]')).toHaveLength(0)
    })

    it('オンのときは、利いている側だけ数を出す', () => {
      const { cell } = renderBoard({ showAttacks: true })
      expect(marks(cell('５八 先手の利き4'))).toEqual([['sente', '▲4']])
      expect(marks(cell('５二 後手の利き4'))).toEqual([['gote', '△4']])
      expect(marks(cell('５五'))).toEqual([])
    })

    it('両方が利いているマスは、先手・後手の順に両方を出し、名前にも含める', () => {
      const { cell } = renderBoard({
        showAttacks: true,
        board: parseBoard([
          ...INITIAL_ROWS.slice(0, 3),
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ v歩 ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          ...INITIAL_ROWS.slice(6)
        ])
      })
      expect(marks(cell('５六 先手の利き1、後手の利き1'))).toEqual([
        ['sente', '▲1'],
        ['gote', '△1']
      ])
    })

    it('駒のあるマスは、駒の名前のあとに利きの数を読む', () => {
      const { cell } = renderBoard({ showAttacks: true })
      expect(cell('７七 先手の歩 先手の利き2')).toBeInTheDocument()
    })
  })

  describe('後手から見た盤', () => {
    it('左上が１九、右下が９一になる', () => {
      const { grid } = renderBoard({ viewer: 'gote' })
      const cells = within(grid).getAllByRole('button')
      expect(cells[0]).toHaveAccessibleName('１九 先手の香')
      expect(cells[8]).toHaveAccessibleName('９九 先手の香')
      expect(cells[80]).toHaveAccessibleName('９一 後手の香')
    })

    it('筋と段の数字も逆に並ぶ', () => {
      const { container } = render(
        <Board
          board={parseBoard(INITIAL_ROWS)}
          selected={null}
          targets={[]}
          checkSquare={null}
          viewer="gote"
          onSquareClick={vi.fn()}
        />
      )
      expect(container.querySelector('.board__files')).toHaveTextContent('123456789')
      expect(container.querySelector('.board__ranks')).toHaveTextContent('九八七六五四三二一')
    })

    it('後手の駒が上を、先手の駒が下を向く', () => {
      const { cell } = renderBoard({ viewer: 'gote' })
      const facing = (name: string) =>
        within(cell(name)).getByRole('img').getAttribute('data-facing')
      expect(facing('５一 後手の玉')).toBe('up')
      expect(facing('５九 先手の王')).toBe('down')
    })

    it('押したマスと、選択・動けるマス・王手の表示は、盤を回しても同じマスになる', async () => {
      const { cell, onSquareClick } = renderBoard({
        viewer: 'gote',
        selected: sq('３三'),
        targets: [sq('３四')],
        checkSquare: sq('５一')
      })
      await userEvent.click(cell('３四'))
      expect(onSquareClick).toHaveBeenCalledWith(sq('３四'))
      expect(cell('３三 後手の歩')).toHaveAttribute('data-state', 'selected')
      expect(cell('３四')).toHaveAttribute('data-state', 'hint')
      expect(cell('５一 後手の玉')).toHaveAttribute('data-state', 'check')
    })

    it('駒を滑らせる向きも逆になる', () => {
      const slide = { from: sq('３三'), to: sq('２四') }
      const slideStyle = () =>
        within(screen.getByRole('button', { name: '３三 後手の歩' }))
          .getByRole('img')
          .getAttribute('style')
      renderBoard({ viewer: 'gote', slide })
      expect(slideStyle()).toContain('--slide-cols: -1')
      expect(slideStyle()).toContain('--slide-rows: -1')
    })

    it('利きの札は、手前の側を左下に置く', () => {
      const { cell } = renderBoard({ viewer: 'gote', showAttacks: true })
      const near = cell('３四 後手の利き1').querySelector('[data-attack]')
      expect(near).toHaveAttribute('data-near', 'true')
    })
  })

  describe('指し終わった手を動かして見せる', () => {
    const board = parseBoard(INITIAL_ROWS)
    const rook = { type: 'rook', owner: 'gote', promoted: false } as const
    /** ３三から８二へ動いた飛 */
    const moved = {
      kind: 'move',
      player: 'gote',
      from: sq('３三'),
      to: sq('８二'),
      piece: rook,
      promote: false,
      captured: null
    } as const
    const styleOf = (cell: HTMLElement) => within(cell).getByRole('img').getAttribute('style')

    it('盤上の駒は、元のマスからの距離だけずらした所から動く', () => {
      const { cell } = renderBoard({ board, arrival: moved })
      const piece = within(cell('８二 後手の飛')).getByRole('img')
      expect(piece).toHaveAttribute('data-arriving', 'move')
      // ３三は８二から見て、右へ 5、下へ 1
      expect(piece.getAttribute('style')).toContain('--from-cols: 5')
      expect(piece.getAttribute('style')).toContain('--from-rows: 1')
    })

    it('後手を手前にすると、向きも逆になる', () => {
      const { cell } = renderBoard({ board, viewer: 'gote', arrival: moved })
      expect(styleOf(cell('８二 後手の飛'))).toContain('--from-cols: -5')
      expect(styleOf(cell('８二 後手の飛'))).toContain('--from-rows: -1')
    })

    it('取られた駒を、動いている間だけ残す。マスの名前は変えない', () => {
      const captured = { type: 'pawn', owner: 'sente', promoted: false } as const
      const { cell } = renderBoard({ board, arrival: { ...moved, captured } })
      expect(cell('８二 後手の飛').querySelector('.board-cell__captured')).toHaveTextContent('歩')
    })

    it('打った駒は、持ち駒から来たことが分かる', () => {
      const { cell } = renderBoard({
        board,
        arrival: { kind: 'drop', player: 'gote', pieceType: 'rook', to: sq('８二') }
      })
      const piece = within(cell('８二 後手の飛')).getByRole('img')
      expect(piece).toHaveAttribute('data-arriving', 'drop')
    })
  })

  it('成ったばかりの駒だけ、成る前の字から裏返す', () => {
    const before = { type: 'pawn', owner: 'sente', promoted: false } as const
    const { cell } = renderBoard({ flip: { square: sq('７七'), before, delayMs: 400 } })
    const piece = within(cell('７七 先手の歩')).getByRole('img')
    expect(piece.getAttribute('style')).toContain('--flip-delay: 400ms')
    expect(piece.querySelector('.piece__side--before')).toHaveTextContent('歩')
    expect(piece.querySelectorAll('.piece__side')).toHaveLength(2)
    expect(document.querySelectorAll('[data-flipping]')).toHaveLength(1)
  })

  describe('王手の光', () => {
    const flashes = () => document.querySelectorAll('.board-cell__flash')
    const drop = { kind: 'drop', player: 'gote', pieceType: 'gold', to: sq('58') } as const

    it('王手なら、玉のマスを光らせる。選んでいても作り直さない', () => {
      const { cell } = renderBoard({
        checkSquare: sq('59'),
        selected: sq('59'),
        flashesCheck: true
      })
      expect(flashes()).toHaveLength(1)
      expect(cell('５九 先手の王')).toContainElement(flashes()[0] as HTMLElement)
    })

    it.each<[string, Partial<BoardProps>]>([
      ['王手でない', { flashesCheck: true }],
      ['駒が着くまで', { flashesCheck: true, checkSquare: sq('59'), arrival: drop }],
      ['動きがなし', { checkSquare: sq('59') }]
    ])('%sときは光らせない', (_name, props) => {
      renderBoard(props)
      expect(flashes()).toHaveLength(0)
    })
  })

  describe('直前の手の印', () => {
    const marked = (value: string) =>
      [...document.querySelectorAll(`[data-last="${value}"]`)].map((el) =>
        el.getAttribute('aria-label')
      )

    it('盤の駒を動かした手は、行き先と元のマスに印を付ける', () => {
      const pawn = { type: 'pawn', owner: 'sente', promoted: false } as const
      renderBoard({
        lastMove: {
          kind: 'move',
          player: 'sente',
          piece: pawn,
          from: sq('77'),
          to: sq('76'),
          captured: null,
          promote: false
        }
      })
      expect(marked('to')).toEqual(['７六'])
      expect(marked('from')).toEqual(['７七 先手の歩'])
    })

    it('打った手は、行き先だけに印を付ける', () => {
      renderBoard({ lastMove: { kind: 'drop', player: 'sente', pieceType: 'gold', to: sq('55') } })
      expect(marked('to')).toEqual(['５五'])
      expect(marked('from')).toEqual([])
    })

    it('王手・選択・移動先のマスは、その状態を保ったまま印の属性を持つ', () => {
      const { cell } = renderBoard({
        checkSquare: sq('59'),
        lastMove: { kind: 'drop', player: 'gote', pieceType: 'gold', to: sq('59') }
      })
      expect(cell('５九 先手の王')).toHaveAttribute('data-state', 'check')
      expect(cell('５九 先手の王')).toHaveAttribute('data-last', 'to')
    })
  })
})

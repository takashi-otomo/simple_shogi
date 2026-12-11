import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { App } from './App'
import { createInitialGameState } from './domain/game'
import { isInCheck } from './domain/rules'
import type { GameState, Position } from './domain/types'
import { makePosition, sq, squaresToCodes } from './test/fixtures'

const ALL_HAND = { rook: 1, bishop: 1, gold: 1, silver: 1, knight: 1, lance: 1, pawn: 1 }
const HAND_NAMES = ['飛', '角', '金', '銀', '桂', '香', '歩']

const board = () => screen.getByRole('grid', { name: '将棋盤' })

/** 盤のマス。アクセシブル名は「７七 先手の歩」、空きマスは「７六」 */
const cell = (name: string) => within(board()).getByRole('button', { name })

const komadai = (name: '先手の持ち駒' | '後手の持ち駒') => screen.getByRole('region', { name })

const handButton = (owner: '先手' | '後手', piece: string, count = 1) =>
  within(komadai(`${owner}の持ち駒`)).getByRole('button', { name: `${piece} ${count}枚` })

/** 移動先・打てる先としてハイライトされているマス（'76' 形式の昇順） */
function highlighted(): string[] {
  const cells = within(board())
    .getAllByRole('button')
    .filter((el) => ['hint', 'capture'].includes(el.getAttribute('data-state') ?? ''))
  return squaresToCodes(cells.map((el) => sq(el.getAttribute('aria-label')!.slice(0, 2))))
}

/** 盤の全マスの名前（駒の配置の比較用） */
const boardSnapshot = () =>
  within(board())
    .getAllByRole('button')
    .map((el) => el.getAttribute('aria-label'))

function playingFrom(position: Position): UserEvent {
  const game: GameState = {
    ...createInitialGameState(),
    status: 'playing',
    position,
    inCheck: isInCheck(position.board, position.turn)
  }
  const user = userEvent.setup()
  render(<App initialGame={game} />)
  return user
}

/** 全 81 マスのうち、except に当たらないマス */
function squaresExcept(except: (file: number, rank: number) => boolean): string[] {
  const codes: string[] = []
  for (let file = 1; file <= 9; file++) {
    for (let rank = 1; rank <= 9; rank++) {
      if (!except(file, rank)) codes.push(`${file}${rank}`)
    }
  }
  return codes.sort()
}

describe('App（反則の防止・統合テスト）', { timeout: 30000 }, () => {
  describe('持ち駒を全 7 種持つ局面の打てるマス', () => {
    // 先手の歩は７筋と２筋にある。４筋の「と」と８筋の後手の歩は二歩にならない
    const sentePosition = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ v歩 ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ^と ・ ^歩 ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: ALL_HAND
    })
    const senteOccupied = ['51', '59', '83', '44', '24', '77']

    // 先手の局面を 180 度回した配置
    const gotePosition = makePosition({
      rows: [
        '・ ・ ・ ・ v王 ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ v歩 ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ v歩 ・ vと ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ^歩 ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      turn: 'gote',
      goteHand: ALL_HAND
    })
    const goteOccupied = ['59', '51', '27', '66', '86', '33']

    const cases = [
      {
        owner: '先手' as const,
        position: sentePosition,
        occupied: senteOccupied,
        pawnFiles: [7, 2],
        lastRank: (rank: number) => rank === 1,
        lastTwoRanks: (rank: number) => rank <= 2
      },
      {
        owner: '後手' as const,
        position: gotePosition,
        occupied: goteOccupied,
        pawnFiles: [3, 8],
        lastRank: (rank: number) => rank === 9,
        lastTwoRanks: (rank: number) => rank >= 8
      }
    ]

    describe.each(cases)(
      '$owner（手番）',
      ({ owner, position, occupied, pawnFiles, lastRank, lastTwoRanks }) => {
        const isOccupied = (file: number, rank: number) => occupied.includes(`${file}${rank}`)
        const anyEmpty = squaresExcept(isOccupied)
        const expected: [string, number, string[]][] = [
          ['飛', 75, anyEmpty],
          ['角', 75, anyEmpty],
          ['金', 75, anyEmpty],
          ['銀', 75, anyEmpty],
          ['桂', 58, squaresExcept((f, r) => isOccupied(f, r) || lastTwoRanks(r))],
          ['香', 67, squaresExcept((f, r) => isOccupied(f, r) || lastRank(r))],
          [
            '歩',
            53,
            squaresExcept((f, r) => isOccupied(f, r) || lastRank(r) || pawnFiles.includes(f))
          ]
        ]

        it.each(expected)(
          '%sを選ぶと、ルールどおりの %i マスだけがハイライトされる',
          async (piece, count, squares) => {
            const user = playingFrom(position)

            await user.click(handButton(owner, piece))

            expect(handButton(owner, piece)).toHaveAttribute('aria-pressed', 'true')
            expect(highlighted()).toHaveLength(count)
            expect(highlighted()).toEqual(squares)
          }
        )
      }
    )

    it('後手の持ち駒は全 7 種とも逆さ表示（data-owner=gote）になる', () => {
      playingFrom(gotePosition)

      for (const name of HAND_NAMES) {
        const owned = handButton('後手', name).querySelectorAll('[data-owner]')
        expect(owned).toHaveLength(1)
        expect(owned[0]).toHaveAttribute('data-owner', 'gote')
      }
    })

    it.each([
      { owner: '先手' as const, position: sentePosition, target: '７五' },
      { owner: '後手' as const, position: gotePosition, target: '３五' }
    ])(
      '$owner の手番で二歩になるマス（$target）をクリックしても歩は打たれない',
      async ({ owner, position, target }) => {
        const user = playingFrom(position)
        const before = boardSnapshot()

        await user.click(handButton(owner, '歩'))
        await user.click(cell(target))

        expect(boardSnapshot()).toEqual(before)
        expect(handButton(owner, '歩')).toHaveAttribute('aria-pressed', 'false')
        expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
        expect(screen.getByRole('status')).toHaveTextContent(`${owner}の番です`)
      }
    )
  })

  describe('打ち歩詰め', () => {
    // １二に歩を打つと後手玉は詰む（２一は後手の桂、１二と２二には２三の金が利いている）
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ ・ ・ ・ v桂 v王',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ^金 ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { pawn: 1, gold: 1, silver: 1, lance: 1 }
    })

    it('詰みになる１二は歩のハイライトに含まれず、クリックしても打てない', async () => {
      const user = playingFrom(position)
      const before = boardSnapshot()

      await user.click(handButton('先手', '歩'))

      expect(highlighted()).toContain('13')
      expect(highlighted()).not.toContain('12')

      await user.click(cell('１二'))

      expect(boardSnapshot()).toEqual(before)
      expect(handButton('先手', '歩')).toBeInTheDocument()
      expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it.each(['金', '銀', '香'])(
      '%sを１二に打つと詰みになり、終局ダイアログが出る',
      async (piece) => {
        const user = playingFrom(position)

        await user.click(handButton('先手', piece))
        expect(highlighted()).toContain('12')
        await user.click(cell('１二'))

        expect(cell(`１二 先手の${piece}`)).toBeInTheDocument()
        const result = screen.getByRole('dialog', { name: '先手の勝ち' })
        expect(result).toHaveTextContent('後手の王が詰みました。')
      }
    )
  })

  describe('王手されているとき', () => {
    // ５一の飛が５九の王に王手している
    const position = makePosition({
      rows: [
        '・ ・ ・ ・ v飛 ・ ・ ・ v王',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ・ ・ ・ ・ ・',
        '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
        '・ ・ ・ ^金 ・ ・ ・ ・ ・',
        '・ ・ ・ ・ ^王 ・ ・ ・ ・'
      ],
      senteHand: { gold: 1, pawn: 1, knight: 1 }
    })

    it('王手と関係ない駒の移動はハイライトされず、指せない', async () => {
      const user = playingFrom(position)
      const before = boardSnapshot()
      expect(screen.getByRole('status')).toHaveTextContent('王手されています')

      await user.click(cell('７七 先手の歩'))
      expect(highlighted()).toEqual([])
      await user.click(cell('７六'))

      expect(boardSnapshot()).toEqual(before)
      expect(screen.getByRole('status')).toHaveTextContent('王手されています')
    })

    it('盤上の駒は合駒になるマスだけ、王は利きから逃げるマスだけがハイライトされる', async () => {
      const user = playingFrom(position)

      await user.click(cell('６八 先手の金'))
      expect(highlighted()).toEqual(['57', '58'])

      await user.click(cell('５九 先手の王'))
      expect(highlighted()).toEqual(['48', '49', '69'])
    })

    it.each([
      ['金', ['52', '53', '54', '55', '56', '57', '58']],
      ['歩', ['52', '53', '54', '55', '56', '57', '58']],
      ['桂', ['53', '54', '55', '56', '57', '58']]
    ])('%sは合駒になるマスだけに打てる', async (piece, squares) => {
      const user = playingFrom(position)

      await user.click(handButton('先手', piece))

      expect(highlighted()).toEqual(squares)
    })

    it('合駒にならない駒打ちはクリックしても指せない', async () => {
      const user = playingFrom(position)
      const before = boardSnapshot()

      await user.click(handButton('先手', '金'))
      await user.click(cell('７五'))

      expect(boardSnapshot()).toEqual(before)
      expect(handButton('先手', '金')).toHaveAttribute('aria-pressed', 'false')
      expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
    })
  })

  describe('ピンされた駒', () => {
    it.each([
      {
        title: '縦にピンされた銀は前にしか動けない',
        rows: [
          '・ ・ ・ ・ v飛 ・ ・ ・ v王',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^銀 ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        piece: '５七 先手の銀',
        targets: ['56'],
        offLine: '４六'
      },
      {
        title: '縦にピンされた飛は筋の上だけ（王手駒を取る手を含む）',
        rows: [
          '・ ・ ・ ・ v飛 ・ ・ ・ v王',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^飛 ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        piece: '５五 先手の飛',
        targets: ['51', '52', '53', '54', '56', '57', '58'],
        offLine: '４五'
      },
      {
        title: '斜めにピンされた金は斜めの線の上だけ',
        rows: [
          '・ ・ ・ ・ ・ ・ ・ ・ v王',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ v角',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ・ ・ ^金 ・ ・',
          '・ ・ ・ ・ ・ ・ ・ ・ ・',
          '・ ・ ・ ・ ^王 ・ ・ ・ ・'
        ],
        piece: '３七 先手の金',
        targets: ['26'],
        offLine: '３六'
      }
    ])('$title', async ({ rows, piece, targets, offLine }) => {
      const user = playingFrom(makePosition({ rows }))
      const before = boardSnapshot()

      await user.click(cell(piece))
      expect(highlighted()).toEqual(targets)
      await user.click(cell(offLine))

      expect(boardSnapshot()).toEqual(before)
      expect(screen.queryByRole('list', { name: '棋譜' })).not.toBeInTheDocument()
    })
  })

  describe('行き所のない駒の強制成り', () => {
    // 王は盤の端に置き、確認する駒だけを row に置く
    const positionWith = (row: number, line: string, turn: 'sente' | 'gote' = 'sente') => {
      const rows = Array.from({ length: 9 }, () => '・ ・ ・ ・ ・ ・ ・ ・ ・')
      rows[0] = 'v王 ・ ・ ・ ・ ・ ・ ・ ・'
      rows[8] = '・ ・ ・ ・ ・ ・ ・ ・ ^王'
      rows[row] = line
      return makePosition({ rows, turn })
    }
    const at5 = (token: string) => `・ ・ ・ ・ ${token} ・ ・ ・ ・`

    it.each([
      ['先手の歩', positionWith(1, at5('^歩')), '５二 先手の歩', '５一', '５一 先手のと'],
      ['先手の香', positionWith(2, at5('^香')), '５三 先手の香', '５一', '５一 先手の成香'],
      [
        '先手の桂（二段目）',
        positionWith(3, at5('^桂')),
        '５四 先手の桂',
        '４二',
        '４二 先手の成桂'
      ],
      [
        '先手の桂（一段目）',
        positionWith(2, at5('^桂')),
        '５三 先手の桂',
        '６一',
        '６一 先手の成桂'
      ],
      ['後手の歩', positionWith(7, at5('v歩'), 'gote'), '５八 後手の歩', '５九', '５九 後手のと'],
      ['後手の香', positionWith(6, at5('v香'), 'gote'), '５七 後手の香', '５九', '５九 後手の成香'],
      [
        '後手の桂（八段目）',
        positionWith(5, at5('v桂'), 'gote'),
        '５六 後手の桂',
        '６八',
        '６八 後手の成桂'
      ]
    ])(
      '%sは確認なしで自動的に成り、通知が出る',
      async (_title, position, from, to, promotedCell) => {
        const user = playingFrom(position)

        await user.click(cell(from))
        await user.click(cell(to))

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(cell(promotedCell)).toBeInTheDocument()
        expect(screen.getByText('自動で成りました')).toBeInTheDocument()
        expect(screen.getByRole('list', { name: '棋譜' })).toHaveTextContent('成')
      }
    )
  })

  describe('手番でない側', () => {
    const rows = [
      '・ ・ ・ ・ v王 ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ v歩 ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ^歩 ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ・ ・ ・ ・ ・',
      '・ ・ ・ ・ ^王 ・ ・ ・ ・'
    ]

    it.each([
      {
        turn: 'sente' as const,
        other: '後手' as const,
        otherPiece: '３三 後手の歩',
        otherTarget: '３四'
      },
      {
        turn: 'gote' as const,
        other: '先手' as const,
        otherPiece: '７七 先手の歩',
        otherTarget: '７六'
      }
    ])('$other の駒も持ち駒も選べない', async ({ turn, other, otherPiece, otherTarget }) => {
      const user = playingFrom(
        makePosition({ rows, turn, senteHand: ALL_HAND, goteHand: ALL_HAND })
      )
      const before = boardSnapshot()

      await user.click(cell(otherPiece))
      expect(cell(otherPiece)).toHaveAttribute('data-state', 'piece')
      expect(highlighted()).toEqual([])
      await user.click(cell(otherTarget))
      expect(boardSnapshot()).toEqual(before)

      for (const name of HAND_NAMES) {
        const piece = handButton(other, name)
        expect(piece).toBeDisabled()
        await user.click(piece)
        expect(piece).toHaveAttribute('aria-pressed', 'false')
      }
      expect(highlighted()).toEqual([])
    })
  })
})

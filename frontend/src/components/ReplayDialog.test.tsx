import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { squareName } from '../domain/shogi/square'
import { handPieceChar, pieceLabel } from '../domain/shogi/pieces'
import { replayMoveCodes } from '../domain/game/replay'
import type { GameRecord } from '../domain/record/types'
import type { HandPieceType } from '../domain/shogi/types'
import { ReplayDialog } from './ReplayDialog'

const MOVES = ['7776', '3334', '8822+', '3122']

function makeRecord(moves: string[] = MOVES, id = 'game_1'): GameRecord {
  return {
    id,
    startedAt: new Date(2026, 11, 10, 21, 48).toISOString(),
    endedAt: new Date(2026, 11, 10, 21, 55).toISOString(),
    winner: 'sente',
    endReason: 'resign',
    totalMoves: moves.length,
    elapsedSeconds: 382,
    senteSeconds: 200,
    goteSeconds: 182,
    moves
  }
}

function setup(record = makeRecord()) {
  const onClose = vi.fn()
  const view = render(
    <ReplayDialog
      {...panel}
      open
      record={record}
      onClose={onClose}
      extraActions={<button>書き出し</button>}
    />
  )
  return { onClose, view, user: userEvent.setup() }
}

/** 形勢の欄に渡すもの。欄の動きは SituationPanel.test.tsx で確かめる */
const panel = { analyst: { analyze: vi.fn() }, onAnalyzed: vi.fn() }

const { positions, entries } = replayMoveCodes(MOVES)
const slider = () => screen.getByRole('slider', { name: '手数' }) as HTMLInputElement
const btn = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement

describe('ReplayDialog', () => {
  it('開いたら最後の局面と最後の手が出る', () => {
    setup()
    expect(screen.getByRole('dialog', { name: '対局の再生' })).toBeInTheDocument()
    expect(slider().value).toBe(String(MOVES.length))
    expect(screen.getByText(`${MOVES.length}手目 ${entries[3].notation}`)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: new RegExp(entries[3].notation) })).toHaveAttribute(
      'aria-current',
      'step'
    )
    expect(screen.getByText(/先手の勝ち/)).toBeInTheDocument()
    expect(screen.getByText(/12月10日 21:48/)).toBeInTheDocument()
  })

  it.each([
    ['調べた後', undefined],
    [
      '前に調べてあれば、すぐに',
      { version: 1, evaluations: [0, 0, 900, 900, 900].map((score) => ({ score })) }
    ]
  ])('「この一手」から開くと、%sいちばん大きく動いた手の局面に移る', async (_name, analysis) => {
    const scores = [0, 0, 900, 900, 900]
    const analyze = vi.fn(() => Promise.resolve({ score: scores.shift()! }))
    const onAnalyzed = vi.fn()
    render(
      <ReplayDialog
        open
        findsKeyMove
        record={{ ...makeRecord(), analysis }}
        analyst={{ analyze }}
        onAnalyzed={onAnalyzed}
        onClose={() => {}}
      />
    )
    await waitFor(() => expect(slider().value).toBe('2'))
    expect(onAnalyzed).toHaveBeenCalledTimes(analysis ? 0 : 1)
  })

  it('open が false なら何も出ない', () => {
    render(<ReplayDialog {...panel} open={false} record={makeRecord()} onClose={() => {}} />)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('各ボタンで手数が変わり、端では押せない', async () => {
    const { user } = setup()
    expect(btn('1手進む')).toBeDisabled()
    expect(btn('最後へ')).toBeDisabled()
    await user.click(btn('1手戻る'))
    expect(slider().value).toBe('3')
    await user.click(btn('最初へ'))
    expect(slider().value).toBe('0')
    expect(screen.getByText('開始局面')).toBeInTheDocument()
    expect(btn('最初へ')).toBeDisabled()
    expect(btn('1手戻る')).toBeDisabled()
    await user.click(btn('1手進む'))
    expect(slider().value).toBe('1')
    expect(screen.getByText(`1手目 ${entries[0].notation}`)).toBeInTheDocument()
    await user.click(btn('最後へ'))
    expect(slider().value).toBe('4')
  })

  it('スライダー・キー・棋譜の行で手数が変わる', async () => {
    const { user } = setup()
    const input = slider()
    fireEvent.change(input, { target: { value: '2' } })
    expect(slider().value).toBe('2')
    await user.keyboard('{ArrowLeft}')
    expect(slider().value).toBe('1')
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(slider().value).toBe('3')
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(slider().value).toBe('4')
    await user.click(screen.getByRole('button', { name: new RegExp(entries[1].notation) }))
    expect(slider().value).toBe('2')
  })

  it('全手で局面が replayMoveCodes と一致する', async () => {
    const { user } = setup()
    await user.click(btn('最初へ'))
    for (let n = 0; n <= MOVES.length; n++) {
      expect(slider().value).toBe(String(n))
      const expected = positions[n]
      const cells = within(screen.getByRole('grid', { name: '将棋盤' })).getAllByRole('button')
      expect(cells).toHaveLength(81)
      expected.board.forEach((cols, row) =>
        cols.forEach((piece, col) => {
          const name = squareName({ row, col })
          const label = cells[row * 9 + col].getAttribute('aria-label')
          expect(label).toBe(piece ? `${name} ${pieceLabel(piece)}` : name)
        })
      )
      // 持ち駒の台の表示
      const stand = screen.getByRole('region', { name: '先手の持ち駒' })
      for (const [type, count] of Object.entries(expected.hands.sente)) {
        const char = handPieceChar(type as HandPieceType)
        expect(
          within(stand).getByRole('button', { name: `${char} ${count}枚` })
        ).toBeInTheDocument()
      }
      if (n < MOVES.length) await user.click(btn('1手進む'))
    }
  })

  it('別の対局を渡すと最後の手から始まり、閉じるボタンで onClose が呼ばれる', async () => {
    const { user, onClose, view } = setup()
    await user.click(btn('最初へ'))
    view.rerender(
      <ReplayDialog
        {...panel}
        open
        record={makeRecord(['7776', '3334'], 'game_2')}
        onClose={onClose}
      />
    )
    expect(slider().value).toBe('2')
    await user.click(btn('閉じる'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('extraActions が出る', () => {
    setup()
    expect(btn('書き出し')).toBeInTheDocument()
  })

  describe('対局と同じ配置（リデザイン #101、デザイン 21）', () => {
    const follows = (a: Element, b: Element) =>
      Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING)

    it('左の列に、後手の帯・盤・先手の帯の順に並べ、帯には側を出す', () => {
      setup()
      const gote = screen.getByRole('region', { name: '後手の持ち駒' })
      const sente = screen.getByRole('region', { name: '先手の持ち駒' })
      const board = document.querySelector('.replay-dialog .board') as Element
      expect(follows(gote, board)).toBe(true)
      expect(follows(board, sente)).toBe(true)
      const bands = Array.from(document.querySelectorAll('.replay-dialog__band'))
      expect(bands.map((band) => band.querySelector('.replay-dialog__side')?.textContent)).toEqual([
        '△後手',
        '▲先手'
      ])
    })

    it('盤のすぐ下の操作は「最初へ」「1手戻る」「1手進む」「最後へ」の順に並び、スライダーはその後ろ', () => {
      setup()
      const controls = document.querySelector('.replay-dialog__controls') as HTMLElement
      const names = within(controls)
        .getAllByRole('button')
        .map((button) => button.textContent)
      expect(names).toEqual(['最初へ', '1手戻る', '1手進む', '最後へ'])
      expect(follows(within(controls).getByRole('button', { name: '最後へ' }), slider())).toBe(true)
      expect(follows(screen.getByRole('region', { name: '先手の持ち駒' }), controls)).toBe(true)
    })

    it('右の列に棋譜を置き、書き出し（extraActions）は棋譜の欄の下に出す', () => {
      setup()
      const records = document.querySelector('.replay-dialog__records') as HTMLElement
      expect(within(records).getByRole('heading', { name: '棋譜' })).toBeInTheDocument()
      expect(within(records).getByRole('list', { name: '棋譜' })).toBeInTheDocument()
      expect(within(records).getByRole('button', { name: '書き出し' })).toBeInTheDocument()
    })
  })

  describe('駒の動き', () => {
    const arriving = () => document.querySelector('[data-arriving]')

    it('1 手進めたときだけ動かす。戻して同じ手へ進めても、もう一度動かす', async () => {
      const { user } = setup()
      expect(arriving()).toBeNull()
      await user.click(btn('1手戻る'))
      expect(arriving()).toBeNull()
      await user.click(btn('1手進む'))
      expect(arriving()).toHaveAttribute('data-arriving', 'move')
      await waitFor(() => expect(arriving()).toBeNull())
      await user.click(btn('1手戻る'))
      await user.click(btn('1手進む'))
      expect(arriving()).not.toBeNull()
      await user.click(btn('最初へ'))
      expect(arriving()).toBeNull()
      await user.click(btn('最後へ'))
      expect(arriving()).toBeNull()
    })

    it('「なし」なら動かさない', async () => {
      render(
        <ReplayDialog
          {...panel}
          open
          record={makeRecord()}
          onClose={vi.fn()}
          animatesMoves={false}
        />
      )
      const user = userEvent.setup()
      await user.click(btn('最初へ'))
      await user.click(btn('1手進む'))
      expect(arriving()).toBeNull()
    })
  })

  it('直前の手の行き先と元のマスに印を付ける', async () => {
    const { user } = setup()
    const marks = () =>
      ['from', 'to'].map((v) =>
        document.querySelector(`[data-last="${v}"]`)?.getAttribute('aria-label')?.slice(0, 2)
      )
    // 4 手目は △２二銀（３一から）
    expect(marks()).toEqual(['３一', '２二'])
    await user.click(btn('最初へ'))
    expect(marks()).toEqual([undefined, undefined])
  })

  it('記録の指し手が壊れていて指し直せないときは、再生できないことを伝える', () => {
    render(
      <ReplayDialog
        {...panel}
        open
        record={{ ...baseRecordForBrokenTest(), moves: ['7776', '7775'] }}
        onClose={() => {}}
      />
    )
    expect(screen.getByRole('dialog', { name: '対局の再生' })).toHaveTextContent(
      'この対局の記録は読み込めないため、再生できません。'
    )
  })
})

function baseRecordForBrokenTest() {
  return {
    id: 'broken',
    startedAt: '2026-12-19T01:00:00.000Z',
    endedAt: '2026-12-19T01:10:00.000Z',
    winner: 'sente' as const,
    endReason: 'resign' as const,
    totalMoves: 2,
    elapsedSeconds: 600,
    senteSeconds: 300,
    goteSeconds: 300
  }
}

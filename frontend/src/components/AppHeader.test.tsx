import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppHeader, type AppHeaderProps } from './AppHeader'
import { LOGO_SRC } from './Logo'

function renderHeader(overrides: Partial<AppHeaderProps> = {}) {
  const props: AppHeaderProps = {
    status: 'playing',
    elapsedSeconds: 272,
    canUndo: true,
    soundEnabled: true,
    onToggleSound: vi.fn(),
    showAttacks: false,
    onToggleAttacks: vi.fn(),
    animatesMoves: true,
    onToggleAnimation: vi.fn(),
    onStart: vi.fn(),
    onUndo: vi.fn(),
    onResign: vi.fn(),
    onReset: vi.fn(),
    onOpenGuide: vi.fn(),
    onOpenInbox: vi.fn(),
    unread: false,
    mode: 'game',
    modeName: 'ストーリー',
    onOpenModes: vi.fn(),
    ...overrides
  }
  render(<AppHeader {...props} />)
  return props
}

const button = (name: string) => screen.getByRole('button', { name })
const queryButton = (name: string) => screen.queryByRole('button', { name })

describe('AppHeader', () => {
  it('ブランド名を表示する', () => {
    renderHeader()
    expect(screen.getByText('シンプル将棋')).toBeInTheDocument()
  })

  it('ロゴは共通の Logo（favicon と同じ駒の絵）で描き、文字のロゴは使わない', () => {
    const { container } = render(
      <AppHeader
        status="playing"
        elapsedSeconds={0}
        canUndo={false}
        soundEnabled
        onToggleSound={vi.fn()}
        showAttacks={false}
        onToggleAttacks={vi.fn()}
        animatesMoves
        onToggleAnimation={vi.fn()}
        onStart={vi.fn()}
        onUndo={vi.fn()}
        onResign={vi.fn()}
        onReset={vi.fn()}
        onOpenGuide={vi.fn()}
        onOpenInbox={vi.fn()}
        unread={false}
        mode="game"
        modeName="ストーリー"
        onOpenModes={vi.fn()}
      />
    )
    const brand = container.querySelector('.app-header__brand')
    expect(brand?.querySelector('img.logo')).toHaveAttribute('src', LOGO_SRC)
    expect(brand).toHaveTextContent(/^シンプル将棋$/)
  })

  it.each([
    [0, '0:00'],
    [272, '4:32'],
    [3600, '1:00:00']
  ])('経過時間 %i 秒を %s と表示する', (seconds, text) => {
    renderHeader({ elapsedSeconds: seconds })
    expect(screen.getByText(text)).toBeInTheDocument()
  })

  it('idle: 「対局を始める」(primary) があり、投了は disabled', () => {
    renderHeader({ status: 'idle' })
    expect(button('対局を始める')).toHaveAttribute('data-kind', 'primary')
    expect(queryButton('新しい対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeDisabled()
    expect(button('初めからやり直す')).toBeEnabled()
  })

  it('playing: 開始ボタンは出さず、投了と初めからやり直すが有効', () => {
    renderHeader({ status: 'playing' })
    expect(queryButton('対局を始める')).not.toBeInTheDocument()
    expect(queryButton('新しい対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeEnabled()
    expect(button('初めからやり直す')).toBeEnabled()
  })

  it('finished: 「新しい対局を始める」(primary) があり、投了は disabled', () => {
    renderHeader({ status: 'finished' })
    expect(button('新しい対局を始める')).toHaveAttribute('data-kind', 'primary')
    expect(queryButton('対局を始める')).not.toBeInTheDocument()
    expect(button('投了')).toBeDisabled()
    expect(button('初めからやり直す')).toBeEnabled()
  })

  it.each(['idle', 'playing', 'finished'] as const)(
    '%s: いまのモード名を押すと、遊び方を選ぶ画面を開く',
    async (status) => {
      const props = renderHeader({ status })
      expect(button('モード: ストーリー')).toHaveTextContent('ストーリー')
      await userEvent.setup().click(button('モード: ストーリー'))
      expect(props.onOpenModes).toHaveBeenCalledOnce()
    }
  )

  it.each([
    [false, '動き なし'],
    [true, '動き あり']
  ])('駒の動きが %s なら「%s」と出し、押すと切り替えを呼ぶ', async (animatesMoves, text) => {
    const props = renderHeader({ animatesMoves })
    expect(button('駒の動き')).toHaveTextContent(text)
    expect(button('駒の動き')).toHaveAttribute('aria-pressed', String(animatesMoves))
    await userEvent.setup().click(button('駒の動き'))
    expect(props.onToggleAnimation).toHaveBeenCalledOnce()
  })

  // ベルは絵だけなので、下の並びでは空の文字になる
  it.each([
    [false, '通知を開く'],
    [true, '通知を開く、未読あり']
  ])('未読が %s なら、ベルの名前は「%s」。押すと通知を開く', async (unread, name) => {
    const props = renderHeader({ unread })
    await userEvent.setup().click(button(name))
    expect(props.onOpenInbox).toHaveBeenCalledOnce()
  })

  it('詰将棋モードでは、対局の操作と経過時間を出さず、利き・音・遊び方を残す', () => {
    renderHeader({ mode: 'tsume', modeName: '詰将棋', status: 'idle' })
    expect(screen.getAllByRole('button').map((el) => el.textContent)).toEqual([
      '詰将棋',
      '利き なし',
      '動き あり',
      '音 あり',
      '遊び方',
      ''
    ])
    expect(screen.queryByText('対局経過')).not.toBeInTheDocument()
  })

  it.each([
    [false, '利き なし'],
    [true, '利き あり']
  ])('利きの表示が %s なら「%s」と出し、押すと切り替えを呼ぶ', async (showAttacks, text) => {
    const props = renderHeader({ showAttacks })
    expect(button('利き')).toHaveTextContent(text)
    expect(button('利き')).toHaveAttribute('aria-pressed', String(showAttacks))
    await userEvent.setup().click(button('利き'))
    expect(props.onToggleAttacks).toHaveBeenCalledTimes(1)
  })

  it('投了は danger-outline、初めからやり直すは secondary', () => {
    renderHeader()
    expect(button('投了')).toHaveAttribute('data-kind', 'danger-outline')
    expect(button('初めからやり直す')).toHaveAttribute('data-kind', 'secondary')
  })

  it.each([
    ['idle', '対局を始める'],
    ['finished', '新しい対局を始める']
  ] as const)('%s の「%s」で onStart を呼ぶ', async (status, name) => {
    const user = userEvent.setup()
    const props = renderHeader({ status })
    await user.click(button(name))
    expect(props.onStart).toHaveBeenCalledTimes(1)
    expect(props.onResign).not.toHaveBeenCalled()
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it('「待った」は secondary (md) で、canUndo が true なら有効', () => {
    renderHeader({ canUndo: true })
    expect(button('待った')).toBeEnabled()
    expect(button('待った')).toHaveAttribute('data-kind', 'secondary')
    expect(button('待った')).toHaveAttribute('data-size', 'md')
  })

  it.each(['idle', 'playing', 'finished'] as const)(
    '%s: canUndo が false なら「待った」は disabled',
    (status) => {
      renderHeader({ status, canUndo: false })
      expect(button('待った')).toBeDisabled()
    }
  )

  it('「待った」で onUndo を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('待った'))
    expect(props.onUndo).toHaveBeenCalledTimes(1)
    expect(props.onResign).not.toHaveBeenCalled()
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it.each([
    [
      'idle',
      [
        'ストーリー',
        '対局を始める',
        '待った',
        '投了',
        '初めからやり直す',
        '利き なし',
        '動き あり',
        '音 あり',
        '遊び方',
        ''
      ]
    ],
    [
      'playing',
      [
        'ストーリー',
        '待った',
        '投了',
        '初めからやり直す',
        '利き なし',
        '動き あり',
        '音 あり',
        '遊び方',
        ''
      ]
    ],
    [
      'finished',
      [
        'ストーリー',
        '新しい対局を始める',
        '待った',
        '投了',
        '初めからやり直す',
        '利き なし',
        '動き あり',
        '音 あり',
        '遊び方',
        ''
      ]
    ]
  ] as const)('%s: 操作ボタンが決まった順に並ぶ', (status, names) => {
    renderHeader({ status })
    expect(screen.getAllByRole('button').map((el) => el.textContent)).toEqual(names)
  })

  it.each([
    [true, '音 あり'],
    [false, '音 なし']
  ])('音の切り替え: soundEnabled=%s なら aria-pressed と文字に状態を示す', (enabled, text) => {
    renderHeader({ soundEnabled: enabled })
    expect(button('音')).toHaveAttribute('aria-pressed', String(enabled))
    expect(button('音')).toHaveTextContent(text)
  })

  it('音のボタンで onToggleSound を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('音'))
    expect(props.onToggleSound).toHaveBeenCalledTimes(1)
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it('投了で onResign を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('投了'))
    expect(props.onResign).toHaveBeenCalledTimes(1)
    expect(props.onReset).not.toHaveBeenCalled()
  })

  it('初めからやり直すで onReset を呼ぶ', async () => {
    const user = userEvent.setup()
    const props = renderHeader()
    await user.click(button('初めからやり直す'))
    expect(props.onReset).toHaveBeenCalledTimes(1)
    expect(props.onResign).not.toHaveBeenCalled()
  })

  it.each([
    ['idle', 'game'],
    ['playing', 'game'],
    ['finished', 'game'],
    ['idle', 'tsume']
  ] as const)('%s（%s）: 公式アカウントへのリンクを、いつも出す', (status, mode) => {
    renderHeader({ status, mode })
    const list = screen.getByRole('list', { name: '公式アカウント' })
    expect(within(list).getAllByRole('link')).toHaveLength(2)
  })

  it('スマホの形では、公式アカウントをヘッダーに置かない（メニューに出す）', () => {
    renderHeader({ onOpenMenu: vi.fn() })
    expect(screen.queryByRole('list', { name: '公式アカウント' })).not.toBeInTheDocument()
  })

  it.each(['idle', 'playing', 'finished'] as const)(
    '%s: 「遊び方」(quiet) で onOpenGuide を呼ぶ',
    async (status) => {
      const user = userEvent.setup()
      const props = renderHeader({ status })
      expect(button('遊び方')).toHaveAttribute('data-kind', 'quiet')
      await user.click(button('遊び方'))
      expect(props.onOpenGuide).toHaveBeenCalledTimes(1)
      expect(props.onReset).not.toHaveBeenCalled()
    }
  )

  describe('操作のまとまり（リデザイン #99、デザイン CX-007）', () => {
    it('待った・投了・初めからやり直すを「対局の操作」にまとめる', () => {
      renderHeader({ status: 'playing' })
      const game = screen.getByRole('group', { name: '対局の操作' })
      for (const name of ['待った', '投了', '初めからやり直す']) {
        expect(within(game).getByRole('button', { name })).toBeInTheDocument()
      }
    })

    it('開始前は「対局を始める」を対局の操作の先頭に置く', () => {
      renderHeader({ status: 'idle' })
      const game = screen.getByRole('group', { name: '対局の操作' })
      expect(within(game).getAllByRole('button')[0]).toHaveAccessibleName('対局を始める')
    })

    it('音・遊び方は「補助の操作」として分ける', () => {
      renderHeader()
      const aux = screen.getByRole('group', { name: '補助の操作' })
      expect(within(aux).getByRole('button', { name: '利き' })).toBeInTheDocument()
      expect(within(aux).getByRole('button', { name: '音' })).toBeInTheDocument()
      expect(within(aux).getByRole('button', { name: '遊び方' })).toBeInTheDocument()
    })

    it('砂時計の横の数字に「対局経過」のラベルを付ける', () => {
      renderHeader({ elapsedSeconds: 272 })
      expect(screen.getByText('対局経過')).toBeInTheDocument()
    })

    it('手番の表示はヘッダーに置かない（盤のすぐ上の状態の行へ移した）', () => {
      renderHeader()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
    })
  })
})

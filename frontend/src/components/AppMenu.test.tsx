import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AppMenu, type AppMenuProps } from './AppMenu'

const props = (change: Partial<AppMenuProps> = {}): AppMenuProps => ({
  open: true,
  mode: 'game',
  showAttacks: false,
  animatesMoves: true,
  soundEnabled: true,
  fullscreen: null,
  onClose: vi.fn(),
  onReset: vi.fn(),
  onOpenKifu: vi.fn(),
  onOpenHistory: vi.fn(),
  onToggleAttacks: vi.fn(),
  onToggleAnimation: vi.fn(),
  onToggleSound: vi.fn(),
  onOpenGuide: vi.fn(),
  onOpenInbox: vi.fn(),
  unread: false,
  ...change
})

const names = () => screen.getAllByRole('button').map((button) => button.textContent)

describe('AppMenu', () => {
  it('対局では、すべての項目を出す', () => {
    render(<AppMenu {...props()} />)
    expect(screen.getByRole('dialog', { name: 'メニュー' })).toBeInTheDocument()
    expect(names()).toEqual([
      '初めからやり直す',
      '棋譜',
      '対局履歴',
      '利き なし',
      '動き あり',
      '音 あり',
      '遊び方',
      '通知',
      '閉じる'
    ])
  })

  it('全画面に対応したブラウザだけに、切り替えを出す', async () => {
    const toggle = vi.fn()
    const { rerender } = render(<AppMenu {...props()} />)
    expect(screen.queryByRole('button', { name: '全画面' })).toBeNull()
    rerender(<AppMenu {...props({ fullscreen: { active: false, toggle } })} />)
    const button = screen.getByRole('button', { name: '全画面' })
    expect(button).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(button)
    expect(toggle).toHaveBeenCalledOnce()
  })

  it('詰将棋では、使える項目だけを出す', () => {
    render(<AppMenu {...props({ mode: 'tsume' })} />)
    expect(names()).toEqual(['利き なし', '動き あり', '音 あり', '遊び方', '通知', '閉じる'])
  })

  it('切り替えは状態を示し、押してもメニューを閉じない', async () => {
    const given = props()
    render(<AppMenu {...given} />)
    const attacks = screen.getByRole('button', { name: '利き' })
    expect(attacks).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: '駒の動き' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '音' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(attacks)
    expect(given.onToggleAttacks).toHaveBeenCalledOnce()
    expect(given.onClose).not.toHaveBeenCalled()
  })

  it.each([
    ['初めからやり直す', 'onReset'],
    ['棋譜', 'onOpenKifu'],
    ['対局履歴', 'onOpenHistory'],
    ['遊び方', 'onOpenGuide'],
    ['通知', 'onOpenInbox']
  ] as const)('「%s」は、メニューを閉じてから開く', async (name, callback) => {
    const given = props()
    render(<AppMenu {...given} />)
    await userEvent.click(screen.getByRole('button', { name }))
    expect(given.onClose).toHaveBeenCalledOnce()
    expect(given[callback]).toHaveBeenCalledOnce()
  })

  it('Esc と、後ろを押すと閉じる', async () => {
    const given = props()
    const { container } = render(<AppMenu {...given} />)
    await userEvent.keyboard('{Escape}')
    await userEvent.click(container.querySelector('.dialog-scrim')!)
    expect(given.onClose).toHaveBeenCalledTimes(2)
  })
})

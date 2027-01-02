import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AppMenu } from './AppMenu'
import { OfficialAccounts } from './OfficialAccounts'

const ACCOUNTS = [
  ['公式 X @simple_shogi（新しいタブで開く）', '@simple_shogi', 'https://x.com/simple_shogi'],
  [
    '公式 Bluesky @simpleshogi.bsky.social（新しいタブで開く）',
    '@simpleshogi.bsky.social',
    'https://bsky.app/profile/simpleshogi.bsky.social'
  ]
] as const

describe('公式アカウントへのリンク', () => {
  it.each(ACCOUNTS)('%s を、アカウント名とアイコンで出し、新しいタブで開く', (name, id, href) => {
    render(<OfficialAccounts />)
    const list = screen.getByRole('list', { name: '公式アカウント' })
    const link = within(list).getByRole('link', { name })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noreferrer')
    // 名前を隠す幅でも、マウスを乗せれば分かるようにする
    expect(link).toHaveAttribute('title', name)
    expect(link).toHaveTextContent(id)
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
  })

  it.each(['game', 'tsume'] as const)('スマホのメニュー（%s）にも、同じリンクを出す', (mode) => {
    const noop = vi.fn()
    render(
      <AppMenu
        open
        mode={mode}
        showAttacks={false}
        animatesMoves
        soundEnabled
        fullscreen={null}
        onClose={noop}
        onOpenKifu={noop}
        onOpenHistory={noop}
        onToggleAttacks={noop}
        onToggleAnimation={noop}
        onToggleSound={noop}
        onOpenGuide={noop}
        onOpenInbox={noop}
        unread={false}
      />
    )
    const menu = screen.getByRole('dialog', { name: 'メニュー' })
    for (const [name, , href] of ACCOUNTS) {
      expect(within(menu).getByRole('link', { name })).toHaveAttribute('href', href)
    }
  })
})

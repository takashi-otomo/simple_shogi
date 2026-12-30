import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Invitation } from '../hooks/useOnlineGame'
import { InvitationDialog } from './OnlineDialogs'

const checking: Invitation = { room: 'r', terms: null, free: null, problem: null }

function show(invitation: Invitation) {
  render(
    <InvitationDialog
      invitation={invitation}
      busy={false}
      onAccept={vi.fn()}
      onRetry={vi.fn()}
      onDecline={vi.fn()}
    />
  )
  return screen.queryByTestId('terms-skeleton')
}

describe('InvitationDialog', () => {
  it('部屋を確かめている間は、条件の骨組みを先に出し、読み上げには出さない', () => {
    expect(show(checking)).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('招待を確かめています…')).toBeVisible()
  })

  it('条件が届いたら、骨組みと入れ替える', () => {
    const terms = { timeControl: { mainSeconds: 600, byoyomiSeconds: 30 }, handicap: null }
    expect(show({ ...checking, terms, free: 'gote' })).not.toBeInTheDocument()
    expect(screen.getByText('あなたの手番')).toBeVisible()
  })

  it('確かめられなかったら、骨組みを消して理由を出す', () => {
    expect(show({ ...checking, problem: 'unreachable' })).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeVisible()
  })
})

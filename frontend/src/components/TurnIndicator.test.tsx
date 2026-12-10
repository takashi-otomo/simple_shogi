import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TurnIndicator } from './TurnIndicator'

describe('TurnIndicator', () => {
  it('role=status で label と detail を表示する', () => {
    render(<TurnIndicator state="turn" label="先手の番です" detail="1手目" />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('先手の番です')
    expect(status).toHaveTextContent('1手目')
  })

  it('detail が null なら label だけを表示する', () => {
    render(<TurnIndicator state="idle" label="対局前です" detail={null} />)
    expect(screen.getByRole('status').textContent).toBe('対局前です')
  })

  it.each(['idle', 'turn', 'check', 'finished'] as const)('data-state=%s を持つ', (state) => {
    render(<TurnIndicator state={state} label="表示" detail={null} />)
    expect(screen.getByRole('status')).toHaveAttribute('data-state', state)
  })
})

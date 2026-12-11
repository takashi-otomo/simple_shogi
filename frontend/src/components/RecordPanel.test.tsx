import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RecordPanel } from './RecordPanel'

describe('RecordPanel', () => {
  it('見出しの名前を持つ region になる', () => {
    render(
      <RecordPanel title="棋譜">
        <p>中身</p>
      </RecordPanel>
    )
    const region = screen.getByRole('region', { name: '棋譜' })
    expect(within(region).getByRole('heading', { level: 2, name: '棋譜' })).toBeInTheDocument()
    expect(within(region).getByText('中身')).toBeInTheDocument()
  })

  it('meta を見出しの横に表示する', () => {
    render(
      <RecordPanel title="棋譜" meta="6手">
        <p>中身</p>
      </RecordPanel>
    )
    expect(
      within(screen.getByRole('region', { name: '棋譜' })).getByText('6手')
    ).toBeInTheDocument()
  })

  it('meta がなければ表示しない', () => {
    const { container } = render(
      <RecordPanel title="対局履歴">
        <p>中身</p>
      </RecordPanel>
    )
    expect(container.querySelector('.record-panel__meta')).toBeNull()
  })

  it('タブは使わない（tablist がない）', () => {
    render(
      <RecordPanel title="棋譜">
        <p>中身</p>
      </RecordPanel>
    )
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { KifuPanel, type KifuPanelProps } from './KifuPanel'

function renderPanel(props: Partial<KifuPanelProps> = {}) {
  const onTabChange = vi.fn()
  const merged: KifuPanelProps = {
    tab: 'kifu',
    onTabChange,
    kifu: <p>棋譜の中身</p>,
    history: <p>履歴の中身</p>,
    ...props
  }
  return { ...render(<KifuPanel {...merged} />), onTabChange, props: merged }
}

describe('KifuPanel', () => {
  it('「記録」の tablist に「棋譜」「対局履歴」の順で 2 つの tab がある', () => {
    renderPanel()

    const tablist = screen.getByRole('tablist', { name: '記録' })
    const tabs = within(tablist).getAllByRole('tab')
    expect(tabs).toHaveLength(2)
    expect(tabs[0]).toHaveAccessibleName('棋譜')
    expect(tabs[1]).toHaveAccessibleName('対局履歴')
  })

  it('tab が kifu なら「棋譜」が選択され、棋譜の中身だけが tabpanel に出る', () => {
    renderPanel({ tab: 'kifu' })

    expect(screen.getByRole('tab', { name: '棋譜' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '対局履歴' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    expect(within(screen.getByRole('tabpanel')).getByText('棋譜の中身')).toBeInTheDocument()
    expect(screen.queryByText('履歴の中身')).not.toBeInTheDocument()
  })

  it('tab が history なら「対局履歴」が選択され、履歴の中身だけが tabpanel に出る', () => {
    renderPanel({ tab: 'history' })

    expect(screen.getByRole('tab', { name: '対局履歴' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: '棋譜' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getAllByRole('tabpanel')).toHaveLength(1)
    expect(within(screen.getByRole('tabpanel')).getByText('履歴の中身')).toBeInTheDocument()
    expect(screen.queryByText('棋譜の中身')).not.toBeInTheDocument()
  })

  it('「対局履歴」をクリックすると onTabChange("history") を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onTabChange } = renderPanel({ tab: 'kifu' })

    await user.click(screen.getByRole('tab', { name: '対局履歴' }))

    expect(onTabChange).toHaveBeenCalledTimes(1)
    expect(onTabChange).toHaveBeenCalledWith('history')
  })

  it('「棋譜」をクリックすると onTabChange("kifu") を呼ぶ', async () => {
    const user = userEvent.setup()
    const { onTabChange } = renderPanel({ tab: 'history' })

    await user.click(screen.getByRole('tab', { name: '棋譜' }))

    expect(onTabChange).toHaveBeenCalledTimes(1)
    expect(onTabChange).toHaveBeenCalledWith('kifu')
  })

  it('表示は props の tab に従う', () => {
    const { rerender, props } = renderPanel({ tab: 'kifu' })

    rerender(<KifuPanel {...props} tab="history" />)

    expect(screen.getByRole('tab', { name: '対局履歴' })).toHaveAttribute('aria-selected', 'true')
    expect(within(screen.getByRole('tabpanel')).getByText('履歴の中身')).toBeInTheDocument()
  })
})

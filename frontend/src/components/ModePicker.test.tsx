import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { ModePicker } from './ModePicker'

const story = STORIES.komorebi
const ids = story.members.map(({ id }) => id)

function renderPicker(beaten: readonly string[]) {
  const onSelect = vi.fn()
  const onClose = vi.fn()
  render(<ModePicker open story={story} beaten={beaten} onSelect={onSelect} onClose={onClose} />)
  return { onSelect, onClose }
}

describe('ModePicker', () => {
  it('5 つの遊び方を、ストーリーを先頭に並べ、選んだものを伝える', async () => {
    const { onSelect } = renderPicker([])
    const modes = ['ストーリー', '対 CPU 戦', '対人戦', '観戦', '詰将棋']
    const buttons = screen.getAllByRole('button').slice(0, 5)
    expect(buttons.map((el) => el.querySelector('strong')!.textContent)).toEqual(modes)
    expect(buttons[0]).toHaveFocus()
    for (const el of buttons) await userEvent.click(el)
    expect(onSelect.mock.calls.flat()).toEqual(['story', 'cpu', 'human', 'watch', 'tsume'])
  })

  it('まだ勝っていなければ、最初の相手と、開き方を出す', () => {
    renderPicker([])
    expect(screen.getByRole('button', { name: /^ストーリー/ })).toHaveTextContent(
      '最初の相手：フウタ'
    )
    expect(screen.getByText('ストーリーで勝つと、その相手と指せる')).toBeVisible()
    expect(screen.getByText('ストーリーで 1 人に勝つと見られる')).toBeVisible()
  })

  it('勝った人数と次の相手を出し、全員に勝ったら、そのことを出す', () => {
    renderPicker(ids.slice(0, 2))
    expect(screen.getByText('2 人に勝利・次の相手：チクサ')).toBeVisible()
    expect(screen.getByText('勝った相手 2 人から選んで対局')).toBeVisible()
  })

  it('全員に勝ったら、もう一度対局できることを出す', () => {
    renderPicker(ids)
    expect(screen.getByText('全員に勝利・もう一度対局できます')).toBeVisible()
  })

  it('「閉じる」と Esc で閉じる', async () => {
    const { onClose } = renderPicker([])
    await userEvent.click(screen.getByRole('button', { name: '閉じる' }))
    await userEvent.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})

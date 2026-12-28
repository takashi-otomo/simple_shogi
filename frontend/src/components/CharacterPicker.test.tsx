import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { characterText } from '../presentation/cpuCharacters'
import { CharacterPicker } from './CharacterPicker'

const story = STORIES.komorebi
const ids = story.members.map(({ id }) => id)

function renderPicker(beaten: readonly string[]) {
  const onSelect = vi.fn()
  const { container } = render(
    <CharacterPicker
      selected={ids[beaten.length]}
      story={story}
      beaten={beaten}
      onSelect={onSelect}
      onBack={vi.fn()}
    />
  )
  return { onSelect, container }
}

describe('CharacterPicker', () => {
  it('勝った相手と次の相手に印を付け、次の相手が選ばれている', () => {
    renderPicker(ids.slice(0, 3))
    expect(
      screen.getByText('勝つと、次の相手が開きます。3 人に勝ちました（全 37 人）。')
    ).toBeVisible()
    expect(screen.getAllByText('勝ち')).toHaveLength(3)
    expect(screen.getByRole('button', { name: /^次の相手 ?カクロウ/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  it('開いていない相手は押せず、名前・絵・クセを、どこにも出さない', async () => {
    const { onSelect, container } = renderPicker([])
    const locked = screen.getAllByRole('button', { name: /^まだ開いていない相手、レベル \d+$/ })
    expect(locked).toHaveLength(36)
    await userEvent.click(locked[0])
    expect(onSelect).not.toHaveBeenCalled()
    for (const member of story.members.slice(1)) {
      expect(container.innerHTML).not.toContain(characterText(member).name)
      expect(container.innerHTML).not.toContain(member.id)
    }
  })

  it('全員に勝つと、次の相手の印がなくなる', () => {
    renderPicker(ids)
    expect(screen.getByText(/^全員に勝ちました（全 37 人）/)).toBeVisible()
    expect(screen.queryByText('次の相手')).not.toBeInTheDocument()
    expect(screen.queryByText('？？？')).not.toBeInTheDocument()
  })
})

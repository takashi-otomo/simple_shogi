import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { UsageEvent } from './application/ports/usage'
import { renderApp } from './test/renderApp'
import { pickMode, setupDialog } from './test/playMode'

function open() {
  const report = vi.fn<(event: UsageEvent) => void>()
  renderApp({ services: { usage: { enabled: true, report } } })
  return { events: () => report.mock.calls.map(([event]) => event) }
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))

describe('使われ方の記録', () => {
  it('遊び方の選択・対局の始まり・終わりを送り、入力した名前は送らない', async () => {
    const { events } = open()
    await pickMode('human')
    const dialog = setupDialog('human')
    await userEvent.type(within(dialog).getByLabelText('先手の名前'), '山田')
    await userEvent.click(within(dialog).getByRole('button', { name: '対局を始める' }))
    await press('投了')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /投了/ }))
    const game = { play_mode: 'human', handicap: 'none', time_limit: false }
    expect(events()).toEqual([
      { name: 'mode_select', params: { play_mode: 'human' } },
      { name: 'game_start', params: game },
      { name: 'game_end', params: { ...game, outcome: 'none', reason: 'resign', moves: 0 } }
    ])
    expect(JSON.stringify(events())).not.toContain('山田')
  })

  it('ストーリーは相手とレベルも送り、途中でやめたら、やめたことを送る', async () => {
    const { events } = open()
    await pickMode('story')
    await userEvent.click(
      within(setupDialog('story')).getByRole('button', { name: '対局を始める' })
    )
    await press('初めからやり直す')
    await press('やり直す')
    const game = expect.objectContaining({
      play_mode: 'story',
      story: 'komorebi',
      character: 'fuuta',
      level: 1
    })
    expect(events().slice(1)).toEqual([
      { name: 'game_start', params: game },
      { name: 'game_leave', params: game }
    ])
  })

  it('詰将棋を始めたことと、遊び方を開いたことを送る', async () => {
    const { events } = open()
    await pickMode('tsume')
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /始める/ })
    )
    await press('遊び方')
    expect(events().map(({ name }) => name)).toEqual(['mode_select', 'tsume_start', 'guide_open'])
  })
})

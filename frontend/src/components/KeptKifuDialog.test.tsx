import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { replayMoveCodes } from '../domain/game/replay'
import type { KeptKifu } from '../domain/record/beyond'
import { KeptKifuDialog } from './KeptKifuDialog'

const MOVES = ['7776', '3334', '2726', '8384']
const setup = (kifu: Partial<KeptKifu> = {}) => {
  const onClose = vi.fn()
  render(
    <KeptKifuDialog
      kifu={{ title: '見出し', firstPly: 1, moves: MOVES, hasGap: true, ...kifu }}
      onClose={onClose}
    />
  )
  return { onClose, rows: within(screen.getByRole('list', { name: '棋譜' })) }
}

describe('預かった棋譜の再生', () => {
  it('はじめの局面から並べる。形勢と書き出しは出さない', async () => {
    const { onClose } = setup()
    const dialog = screen.getByRole('dialog', { name: '見出し' })
    expect(within(dialog).getByText('1〜4 手目')).toBeVisible()
    expect(within(dialog).getByText('開始局面')).toBeVisible()
    expect(within(dialog).queryByText('形勢')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: '1手進む' }))
    expect(within(dialog).getByText('1手目 ▲７六歩')).toBeVisible()
    await userEvent.click(within(dialog).getByRole('button', { name: '閉じる' }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('次の手が空いているときは、最後に番号だけの行を置く。押せない', () => {
    const { rows } = setup()
    const items = rows.getAllByRole('listitem')
    expect(items).toHaveLength(5)
    expect(items[4]).toHaveTextContent(/^5/)
    expect(within(items[4]).queryByRole('button')).not.toBeInTheDocument()
  })

  it('空きがなければ、手だけを並べる', () => {
    expect(setup({ hasGap: false }).rows.getAllByRole('listitem')).toHaveLength(4)
  })

  it('途中から始まる棋譜は、その局面と手数で並べる', async () => {
    const start = replayMoveCodes(MOVES.slice(0, 2)).positions[2]
    const { rows } = setup({ firstPly: 3, start, moves: MOVES.slice(2) })
    expect(screen.getByText('3〜4 手目')).toBeVisible()
    expect(screen.getByRole('button', { name: /７六.*歩/ })).toBeInTheDocument()
    await userEvent.click(rows.getByRole('button', { name: /２六歩/ }))
    expect(screen.getByText('3手目 ▲２六歩')).toBeVisible()
    expect(rows.getAllByRole('listitem').at(-1)).toHaveTextContent(/^5/)
  })
})

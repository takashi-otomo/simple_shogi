import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderApp } from './test/renderApp'

const banner = () => within(screen.getByRole('banner'))
const actionNames = () =>
  within(screen.getByRole('group', { name: '対局の操作' }))
    .getAllByRole('button')
    .map((button) => button.textContent)

describe('スマホの画面', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: !query.includes('reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {}
    }))
  })
  afterEach(() => vi.unstubAllGlobals())

  const begin = async () => {
    renderApp()
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: '対局を始める' })
    )
  }

  it('棋譜と対局履歴は置かず、ヘッダーは対局の操作とメニューだけにする', async () => {
    await begin()
    expect(actionNames()).toEqual(['待った', '投了'])
    expect(screen.queryByRole('region', { name: '棋譜' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '対局履歴' })).not.toBeInTheDocument()
    expect(banner().queryByText('対局経過')).not.toBeInTheDocument()
    expect(banner().queryByRole('button', { name: '遊び方' })).not.toBeInTheDocument()
    expect(banner().getByRole('button', { name: 'メニュー' })).toBeInTheDocument()
  })

  it('対局前は「対局を始める」だけを出す', async () => {
    renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'キャンセル' }))
    expect(actionNames()).toEqual(['対局を始める'])
  })

  it('メニューから棋譜を開いて閉じると、「メニュー」にフォーカスが戻る', async () => {
    await begin()
    const menu = banner().getByRole('button', { name: 'メニュー' })
    await userEvent.click(menu)
    await userEvent.click(screen.getByRole('button', { name: '棋譜' }))
    const dialog = screen.getByRole('dialog', { name: '棋譜' })
    expect(within(dialog).getByRole('button', { name: '棋譜をコピー' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(menu).toHaveFocus()
  })

  it('メニューの「初めからやり直す」は、確認を出す', async () => {
    await begin()
    await userEvent.click(banner().getByRole('button', { name: 'メニュー' }))
    await userEvent.click(screen.getByRole('button', { name: '初めからやり直す' }))
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'やり直す' })).toBeInTheDocument()
  })

  it('詰将棋は、「一覧」をヘッダーに置き、問題の情報と下の操作を置く', async () => {
    renderApp()
    await userEvent.click(screen.getByRole('button', { name: 'キャンセル' }))
    await userEvent.click(screen.getByRole('button', { name: '詰将棋' }))
    await userEvent.click(screen.getByRole('button', { name: '始める' }))
    const info = screen.getByRole('region', { name: '詰将棋' })
    expect(info).toHaveTextContent('1手詰 第1問')
    expect(info).toHaveTextContent('最短 記録なし')
    expect(screen.getByRole('button', { name: 'ヒントを見る' })).toBeInTheDocument()
    await userEvent.click(banner().getByRole('button', { name: '一覧から選ぶ' }))
    expect(screen.getByRole('dialog', { name: '問題を選ぶ' })).toBeInTheDocument()
  })
})

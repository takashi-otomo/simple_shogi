import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { startMode } from './test/playMode'
import { renderApp } from './test/renderApp'
import { saveWinsUpTo } from './test/storyProgress'

const useSettings = (settings: object) =>
  localStorage.setItem('shogi_game_settings_v1', JSON.stringify(settings))
const resign = async () => {
  await userEvent.click(screen.getByRole('button', { name: '投了' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /投了/ }))
  return screen.findByRole('dialog', { name: /の勝ち$/ }, { timeout: 5000 })
}
const rematchIn = (dialog: HTMLElement) =>
  within(dialog).queryByRole('button', { name: 'もう一度対局する' })

describe('負けたあとの再戦', () => {
  afterEach(() => localStorage.clear())

  it('ストーリーで負けたら、開始の画面をはさまず、同じ相手と始められる', async () => {
    saveWinsUpTo(1)
    useSettings({ opponent: 'cpu', mode: 'story', cpu: { side: 'sente', character: 'nodoka' } })
    renderApp({ services: { random: () => 0 } })
    await startMode('story')
    await userEvent.click(rematchIn(await resign())!)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('ノドカ（レベル 1）')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '投了' })).toBeEnabled()
  })

  it('「おまかせ」で決まった相手とも、もう一度指せる', async () => {
    saveWinsUpTo(1)
    useSettings({ opponent: 'cpu', mode: 'story', cpu: { side: 'sente', character: 'random' } })
    let value = 0.99
    renderApp({ services: { random: () => value } })
    await startMode('story')
    expect(screen.getByText('カクロウ（レベル 2）')).toBeInTheDocument()
    const dialog = await resign()
    value = 0
    await userEvent.click(rematchIn(dialog)!)
    expect(screen.getByText('カクロウ（レベル 2）')).toBeInTheDocument()
  })

  it('対 CPU 戦では、相手と駒落ちを変えずに始める', async () => {
    saveWinsUpTo(1)
    useSettings({
      opponent: 'cpu',
      mode: 'free',
      handicap: 'rook',
      cpu: { side: 'sente', practice: 'random', handicapSide: 'cpu' }
    })
    let value = 0.99
    renderApp({ services: { random: () => value } })
    await startMode('cpu')
    expect(screen.getByText('チクサ（レベル 1）')).toBeInTheDocument()
    const pieces = () => screen.getAllByRole('button', { name: /飛/ }).length
    const before = pieces()
    const dialog = await resign()
    value = 0
    await userEvent.click(rematchIn(dialog)!)
    expect(screen.getByText('チクサ（レベル 1）')).toBeInTheDocument()
    expect(pieces()).toBe(before)
  })

  it('人どうしの対局では出さない', async () => {
    useSettings({ opponent: 'human' })
    renderApp()
    await startMode('human')
    expect(rematchIn(await resign())).toBeNull()
  })
})

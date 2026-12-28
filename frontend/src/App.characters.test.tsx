import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { CpuPlayer } from './application/ports/cpuPlayer'
import { createGameSession, gameSessionReducer } from './application/gameSession'
import type { CpuWatch } from './application/cpuWatch'
import { komorebiMember } from './domain/cpu/stories/komorebi'
import { KOMOREBI_TEXT } from './presentation/stories/komorebi'
import { renderApp } from './test/renderApp'
import { saveWinsUpTo } from './test/storyProgress'

/** 指し手を返さない CPU */
const idleCpu: CpuPlayer = { choose: () => new Promise(() => {}) }
const resigningCpu: CpuPlayer = { choose: async () => 'resign' }

const button = (name: string) => screen.getByRole('button', { name })
const band = () => screen.queryByTestId('cpu-cut-in')
const startDialog = () => screen.getByRole('dialog', { name: '対局を始めますか？' })
const start = () =>
  userEvent.click(within(startDialog()).getByRole('button', { name: '対局を始める' }))
const useSettings = (settings: object) =>
  localStorage.setItem('shogi_game_settings_v1', JSON.stringify(settings))
const vsCpu = (character: string) => ({
  opponent: 'cpu',
  cpu: { side: 'sente', character }
})

describe('CPU の相手', () => {
  beforeEach(() => saveWinsUpTo())
  afterEach(() => localStorage.clear())

  it('対局者の欄に名前とアバターを出し、始めに名乗る。やり直すと出し直す', async () => {
    useSettings(vsCpu('kumakichi'))
    const { container } = renderApp({ services: { cpu: idleCpu } })
    await start()
    const plate = container.querySelector('.player-band--gote .player-plate')!
    expect(plate).toHaveTextContent('クマ吉（レベル 9）')
    expect(plate.querySelector('img')).toHaveAttribute('aria-hidden', 'true')
    expect(band()).toHaveTextContent(KOMOREBI_TEXT.characters.kumakichi.greeting)

    await userEvent.click(button('初めからやり直す'))
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: /やり直す/ })
    )
    expect(band()).not.toBeInTheDocument()
    await start()
    expect(band()).toBeInTheDocument()
  })

  it('「おまかせ」は、始まった対局の相手を、その人のレベルで出す', async () => {
    useSettings(vsCpu('random'))
    renderApp({ services: { cpu: idleCpu, random: () => 0 } })
    await start()
    expect(screen.getByText('フウタ（レベル 1）')).toBeInTheDocument()
    expect(band()).toHaveTextContent('フウタ')
  })

  it('自由対戦の CPU には人物がいないので、名前・絵・名乗りを出さない', async () => {
    const cpu = { level: 8, side: 'sente', style: 'yagura', character: 'ginta' }
    useSettings({ opponent: 'cpu', mode: 'free', cpu })
    const { container } = renderApp({ services: { cpu: idleCpu } })
    await start()
    expect(container.querySelector('.player-band--gote .player-plate')).toHaveTextContent(
      'CPU レベル 8'
    )
    expect(container.querySelector('.cpu-avatar')).not.toBeInTheDocument()
    expect(band()).not.toBeInTheDocument()
  })

  it('「動き なし」では名乗りを出さない', async () => {
    useSettings(vsCpu('ginta'))
    renderApp({ services: { cpu: idleCpu } })
    await userEvent.click(within(startDialog()).getByRole('button', { name: 'キャンセル' }))
    await userEvent.click(screen.getByRole('button', { name: /^駒の動き/ }))
    await userEvent.click(button('対局を始める'))
    expect(screen.getByText('ギンタ（レベル 4）')).toBeInTheDocument()
    expect(band()).not.toBeInTheDocument()
  })

  it('観戦は対局者の欄だけに出し、名乗らない', async () => {
    const watch: CpuWatch = {
      sente: { level: 2, character: komorebiMember('furiko'), style: 'shikenbisha' },
      gote: { level: 8, character: komorebiMember('yagura'), style: 'yagura' }
    }
    renderApp({
      initialSession: gameSessionReducer(createGameSession(), { type: 'START', cpu: watch }),
      services: { cpu: idleCpu }
    })
    expect(screen.getByText('フリ子（レベル 2）')).toBeInTheDocument()
    expect(screen.getByText('ヤグラ先生（レベル 8）')).toBeInTheDocument()
    expect(band()).not.toBeInTheDocument()
  })

  it('人どうしの対局では出さない', async () => {
    useSettings({ opponent: 'human' })
    const { container } = renderApp()
    await start()
    expect(band()).not.toBeInTheDocument()
    expect(container.querySelector('.cpu-avatar')).not.toBeInTheDocument()
  })

  it('結果にひとことを出す。保存する記録・履歴・棋譜には名前を入れない', async () => {
    useSettings(vsCpu('ginta'))
    let copied = ''
    renderApp({
      services: {
        cpu: resigningCpu,
        clipboard: { write: async (text) => void (copied = text) }
      }
    })
    await start()
    await userEvent.click(screen.getByRole('button', { name: /７七/ }))
    await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    expect(dialog).toHaveTextContent(`ギンタ「${KOMOREBI_TEXT.characters.ginta.lose}」`)

    await userEvent.click(within(dialog).getByRole('button', { name: '盤面を見る' }))
    await userEvent.click(button('棋譜をコピー'))
    expect(copied).toContain('CPU（棒銀・レベル 4）')
    expect(copied).not.toContain('ギンタ')
    const saved = localStorage.getItem('shogi_game_history_v2')!
    expect(saved).toContain('CPU（棒銀・レベル 4）')
    expect(saved).not.toContain('ギンタ')
    expect(saved).not.toContain('ginta')
    const history = screen.getByRole('region', { name: '対局履歴' })
    expect(history).toHaveTextContent('CPU レベル 4')
    expect(history).not.toHaveTextContent('ギンタ')
  })
})

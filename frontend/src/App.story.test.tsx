import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { CpuPlayer } from './application/ports/cpuPlayer'
import { createLocalStorageGameRecordRepository } from './infrastructure/storage/localStorageGameRecordRepository'
import { cpuRecord } from './test/records'
import { pickMode, setupDialog, startMode } from './test/playMode'
import { renderApp } from './test/renderApp'
import { saveWinsUpTo } from './test/storyProgress'

const resigningCpu: CpuPlayer = { choose: async () => 'resign' }

const useSettings = (settings: object) =>
  localStorage.setItem('shogi_game_settings_v1', JSON.stringify(settings))
const vsCpu = (character?: string) => ({
  opponent: 'cpu',
  mode: 'story',
  cpu: { side: 'sente', character }
})
const savedCharacter = () =>
  JSON.parse(localStorage.getItem('shogi_game_settings_v1')!).cpu.character
const profile = () => screen.getByTestId('cpu-profile')
const start = () => startMode('story')
/** 1 手指して、CPU に投了させる */
const win = async () => {
  await userEvent.click(screen.getByRole('button', { name: /７七/ }))
  await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
  return screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
}

describe('ストーリーで、次の相手を開く', () => {
  afterEach(() => localStorage.clear())

  it('はじめは 1 人目が選ばれていて、勝つと次の相手が開き、そのまま対局できる', async () => {
    useSettings(vsCpu())
    renderApp({ services: { cpu: resigningCpu } })
    await pickMode('story')
    expect(profile()).toHaveTextContent('フウタ')
    await userEvent.click(
      within(setupDialog('story')).getByRole('button', { name: '対局を始める' })
    )
    const dialog = await win()
    expect(await within(dialog).findByText('次の相手が開きました（2 人目）')).toBeVisible()
    expect(dialog).not.toHaveTextContent('挑戦してみませんか')
    expect(
      within(dialog).queryByRole('button', { name: 'もう一度対局する' })
    ).not.toBeInTheDocument()

    await userEvent.click(within(dialog).getByRole('button', { name: 'ノドカと対局する' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('ノドカ（レベル 1）')).toBeInTheDocument()

    const second = await win()
    expect(
      await within(second).findByRole('button', { name: 'チクサと対局する' })
    ).toBeInTheDocument()
  })

  it('勝つと、結果の手前で相手が立ち去り、次の相手が登場する。押すと飛ばし、下のボタンも押せる', async () => {
    useSettings(vsCpu())
    renderApp({ services: { cpu: resigningCpu, random: () => 0 } })
    await start()
    const dialog = await win()
    const entrance = await screen.findByTestId('opened-entrance', {}, { timeout: 3000 })
    expect(entrance).toHaveTextContent('また、指そう')
    await userEvent.click(within(dialog).getByRole('heading', { name: 'あなたの勝ち' }))
    expect(screen.getByTestId('opened-entrance')).toHaveTextContent('ノドカ')
    await userEvent.click(within(dialog).getByRole('button', { name: 'ノドカと対局する' }))
    expect(screen.queryByTestId('opened-entrance')).not.toBeInTheDocument()
    expect(screen.getByText('ノドカ（レベル 1）')).toBeInTheDocument()
  })

  it('勝ったあとに開始の画面を開くと、次の相手が選ばれている。読み込み直しても残る', async () => {
    useSettings(vsCpu())
    const { unmount } = renderApp({ services: { cpu: resigningCpu } })
    await start()
    const dialog = await win()
    await waitFor(() => expect(savedCharacter()).toBe('nodoka'))
    await userEvent.click(within(dialog).getByRole('button', { name: '新しい対局を始める' }))
    expect(profile()).toHaveTextContent('ノドカ')
    unmount()
    renderApp({ services: { cpu: resigningCpu } })
    await pickMode('story')
    expect(profile()).toHaveTextContent('ノドカ')
  })

  it('保存した相手が開いていなければ、次の相手になる', async () => {
    useSettings(vsCpu('chiyo'))
    renderApp({ services: { cpu: resigningCpu } })
    await start()
    expect(screen.getByText('フウタ（レベル 1）')).toBeInTheDocument()
  })

  it('「おまかせ」は、開いている相手の中から決まり、勝っても「おまかせ」のまま', async () => {
    saveWinsUpTo(1)
    useSettings(vsCpu('random'))
    renderApp({ services: { cpu: resigningCpu, random: () => 0.99 } })
    await start()
    expect(screen.getByText('カクロウ（レベル 2）')).toBeInTheDocument()
    const dialog = await win()
    await within(dialog).findByText('次の相手が開きました（5 人目）')
    expect(savedCharacter()).toBe('random')
  })

  it('ストーリーでは、縛りがなくても待ったを使えない', async () => {
    useSettings(vsCpu())
    const cpu: CpuPlayer = {
      choose: async () => ({
        kind: 'move',
        from: { row: 2, col: 6 },
        to: { row: 3, col: 6 },
        promote: false
      })
    }
    renderApp({ services: { cpu, random: () => 0 } })
    await start()
    await userEvent.click(screen.getByRole('button', { name: /７七/ }))
    await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
    await screen.findByText(/３四歩/, {}, { timeout: 5000 })
    expect(screen.getByRole('button', { name: '待った' })).toBeDisabled()
  })

  it('観戦では、勝った相手だけを選べる', async () => {
    saveWinsUpTo(1)
    useSettings({ opponent: 'watch', mode: 'story' })
    renderApp({ services: { cpu: resigningCpu } })
    await pickMode('watch')
    const options = within(screen.getByLabelText('先手の相手')).getAllByRole('option')
    expect(options.map(({ textContent }) => textContent)).toEqual([
      'おまかせ',
      'フウタ（レベル 1・歩が好き）',
      'ノドカ（レベル 1・駒取り好き）',
      'チクサ（レベル 1・桂馬が好き）'
    ])
  })

  it('最後の 1 人に勝つと、全員に勝ったことを知らせる', async () => {
    saveWinsUpTo(19)
    useSettings(vsCpu('chiyo'))
    renderApp({ services: { cpu: resigningCpu } })
    await start()
    const dialog = await win()
    expect(await within(dialog).findByText(/^全員に勝ちました。/)).toBeVisible()
    expect(within(dialog).queryByRole('button', { name: /と対局する$/ })).not.toBeInTheDocument()
  })

  it('早指しと駒落ちに勝つとバッジが 2 つそろい、続けて相手を選べる。縛りでは待ったを使えない', async () => {
    saveWinsUpTo()
    useSettings({ ...vsCpu('fuuta'), challenge: 'quick' })
    localStorage.setItem(
      'shogi_story_badges_v1',
      JSON.stringify({ komorebi: { handicap: ['fuuta'] } })
    )
    let resigns = false
    const cpu: CpuPlayer = {
      choose: async () =>
        resigns
          ? 'resign'
          : { kind: 'move', from: { row: 2, col: 6 }, to: { row: 3, col: 6 }, promote: false }
    }
    renderApp({ services: { cpu, random: () => 0 } })
    await start()
    expect(screen.getAllByText('秒読み残り')).toHaveLength(2)
    await userEvent.click(screen.getByRole('button', { name: /７七/ }))
    await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
    await screen.findByText(/３四歩/, {}, { timeout: 5000 })
    expect(screen.getByRole('button', { name: '待った' })).toBeDisabled()
    resigns = true
    await userEvent.click(screen.getByRole('button', { name: /２七/ }))
    await userEvent.click(screen.getByRole('button', { name: /^２六/ }))
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    expect(dialog).toHaveTextContent('早指しで勝ちました')
    expect(await within(dialog).findByTestId('earned-badge')).toHaveTextContent(
      'フウタに、早指しのバッジが着きました'
    )
    expect(dialog).toHaveTextContent('バッジが 2 つそろいました。達人に挑めます')
    await userEvent.click(within(dialog).getByRole('button', { name: '次の相手を選ぶ' }))
    expect(screen.getByRole('dialog', { name: '相手を選ぶ' })).toHaveTextContent('早指し')
  })

  it('対局の記録を消しても、進みは残る', async () => {
    saveWinsUpTo(1)
    useSettings(vsCpu())
    createLocalStorageGameRecordRepository().add(cpuRecord())
    renderApp({ services: { cpu: resigningCpu } })
    createLocalStorageGameRecordRepository().clear()
    await pickMode('story')
    expect(profile()).toHaveTextContent('カクロウ')
  })

  it('同じレベルに 3 連敗すると、勝った相手との練習をすすめる', async () => {
    saveWinsUpTo(1)
    useSettings(vsCpu())
    const records = createLocalStorageGameRecordRepository()
    for (const id of ['a', 'b']) records.add({ ...cpuRecord({ level: 2, result: 'loss' }), id })
    renderApp({ services: { cpu: resigningCpu } })
    await start()
    await userEvent.click(screen.getByRole('button', { name: '投了' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /投了/ }))
    expect(
      await screen.findByText(
        '対 CPU 戦で、勝った相手や駒落ちの練習もできます。',
        {},
        { timeout: 5000 }
      )
    ).toBeVisible()
  })
})

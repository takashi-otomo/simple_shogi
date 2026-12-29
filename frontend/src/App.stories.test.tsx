import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { CpuPlayer } from './application/ports/cpuPlayer'
import { STORY_IDS } from './domain/cpu/story'
import { renderApp } from './test/renderApp'

const useSettings = (settings: object) =>
  localStorage.setItem('shogi_game_settings_v1', JSON.stringify(settings))
const saved = (key: string) => JSON.parse(localStorage.getItem(key)!)
const resigningCpu: CpuPlayer = { choose: async () => 'resign' }
const renderAll = () => renderApp({ services: { stories: STORY_IDS, cpu: resigningCpu } })

const startDialog = () => screen.getByRole('dialog', { name: '対局を始めますか？' })
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const pickStory = async (name: RegExp) => {
  await click('ストーリーを変える')
  await userEvent.click(
    within(screen.getByRole('dialog', { name: 'ストーリーを選ぶ' })).getByRole('button', { name })
  )
}
const start = () =>
  userEvent.click(within(startDialog()).getByRole('button', { name: '対局を始める' }))
const cpu = { side: 'sente' }

describe('ストーリーの切り替え', () => {
  afterEach(() => localStorage.clear())

  it('公開したストーリーが 1 つだけなら、選ぶ欄と、準備中のストーリーを出さない', () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    renderApp({ services: { stories: ['komorebi'] } })
    expect(screen.queryByRole('button', { name: 'ストーリーを変える' })).not.toBeInTheDocument()
    expect(startDialog()).not.toHaveTextContent('こもれび町')
  })

  it('準備中のストーリーが保存されていたら、こもれび町に戻す', () => {
    useSettings({ opponent: 'cpu', mode: 'story', story: 'apartment', cpu })
    renderApp()
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('選ぶと、相手がそのストーリーの 1 人目に替わり、一覧も入れ替わる', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    renderAll()
    await pickStory(/女子高校の文化祭/)
    expect(startDialog()).toHaveTextContent('海の見える澄浜女子高校の、将棋対決の会場')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('てまり')
    await click('相手を変える')
    const picker = screen.getByRole('dialog', { name: '相手を選ぶ' })
    expect(picker).toHaveTextContent('女子高校の文化祭。勝つと、次の相手が開きます。')
    expect(picker).toHaveTextContent('全 37 人')
    expect(picker).not.toHaveTextContent('フウタ')
  })

  it('「戻る」とキャンセルでは、何も変わらない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    renderAll()
    await click('ストーリーを変える')
    await click('戻る')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
    await pickStory(/古いアパート/)
    await click('キャンセル')
    expect(saved('shogi_game_settings_v1').story ?? 'komorebi').toBe('komorebi')
    // 開始の画面を閉じたあとのボタンは、保存してある設定で、そのまま始める
    await click('対局を始める')
    expect(screen.getByText('フウタ（レベル 1）')).toBeInTheDocument()
  })

  it('進みはストーリーごとに別で、記録にはストーリーと人物を残さない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    renderAll()
    await pickStory(/女子高校の文化祭/)
    await start()
    expect(screen.getByText('てまり（レベル 1）')).toBeInTheDocument()
    await click(/７七/)
    await click(/^７六/)
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    expect(
      await within(dialog).findByRole('button', { name: 'まひろと対局する' })
    ).toBeInTheDocument()
    expect(saved('shogi_story_progress_v1')).toEqual({ komorebi: [], 'girls-school': ['temari'] })
    const record = Object.entries(localStorage).find(([key]) => /record|history/.test(key))
    expect(JSON.stringify(record ?? '')).not.toMatch(/temari|girls-school/)

    await userEvent.click(within(dialog).getByRole('button', { name: '新しい対局を始める' }))
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('まひろ')
    await click('ストーリーを変える')
    expect(screen.getByRole('button', { name: /女子高校/ })).toHaveTextContent(
      '37 人のうち 1 人に勝ちました'
    )
    await click(/こもれび町/)
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('進行のリセットは、選んでいるストーリーだけを、1 人目からに戻す', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu: { ...cpu, character: 'kakurou' } })
    const wins = { komorebi: ['fuuta', 'nodoka', 'chikusa'], 'girls-school': ['temari'] }
    localStorage.setItem('shogi_story_progress_v1', JSON.stringify(wins))
    const { unmount } = renderAll()
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('カクロウ')
    await click('相手を変える')
    await click('進行をリセット')
    await click('リセットする')

    expect(screen.getAllByRole('dialog')).toEqual([startDialog()])
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
    expect(saved('shogi_story_progress_v1')).toEqual({ ...wins, komorebi: [] })
    unmount()
    renderAll()
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('対局の途中に、別のタブでリセットしたら、開いていない相手への勝ちは、進行に数えない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu: { ...cpu, character: 'kakurou' } })
    localStorage.setItem(
      'shogi_story_progress_v1',
      JSON.stringify({ komorebi: ['fuuta', 'nodoka', 'chikusa'] })
    )
    renderAll()
    await start()
    localStorage.setItem('shogi_story_progress_v1', JSON.stringify({ komorebi: [] }))
    expect(screen.getByText('カクロウ（レベル 2）')).toBeInTheDocument()

    await click(/７七/)
    await click(/^７六/)
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    expect(within(dialog).queryByRole('button', { name: /と対局する$/ })).not.toBeInTheDocument()
    expect(saved('shogi_story_progress_v1')).toEqual({ komorebi: [] })
    await userEvent.click(within(dialog).getByRole('button', { name: '新しい対局を始める' }))
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('観戦でも選べて、先手と後手の人物が入れ替わる。自由対戦では出さない', async () => {
    useSettings({ opponent: 'watch', mode: 'story' })
    renderAll()
    await pickStory(/古いアパート/)
    const sente = screen.getByLabelText('先手の相手')
    expect(within(sente).getByRole('option', { name: /^まゆ/ })).toBeInTheDocument()
    expect(within(sente).queryByRole('option', { name: /^フウタ/ })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: '自由対戦' }))
    expect(screen.queryByRole('button', { name: 'ストーリーを変える' })).not.toBeInTheDocument()
  })
})

import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import type { CpuPlayer } from './application/ports/cpuPlayer'
import { STORIES, STORY_IDS } from './domain/cpu/story'
import { pickMode, setupDialog, startMode } from './test/playMode'
import { renderApp } from './test/renderApp'

const useSettings = (settings: object) =>
  localStorage.setItem('shogi_game_settings_v1', JSON.stringify(settings))
const saved = (key: string) => JSON.parse(localStorage.getItem(key)!)
const resigningCpu: CpuPlayer = { choose: async () => 'resign' }
const renderAll = () => renderApp({ services: { stories: STORY_IDS, cpu: resigningCpu } })

const startDialog = () => setupDialog('story')
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const pickStory = async (name: RegExp) => {
  await click('ストーリーを変える')
  await userEvent.click(
    within(screen.getByRole('dialog', { name: 'ストーリーを選ぶ' })).getByRole('button', { name })
  )
}
const start = () =>
  userEvent.click(within(startDialog()).getByRole('button', { name: '対局を始める' }))
/** 描画して、ストーリーの設定を開く */
const openStory = async (render: () => ReturnType<typeof renderApp>) => {
  const view = render()
  await pickMode('story')
  return view
}
const cpu = { side: 'sente' }

describe('ストーリーの切り替え', () => {
  afterEach(() => localStorage.clear())

  it('公開したストーリーが 1 つだけなら、選ぶ欄と、準備中のストーリーを出さない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    await openStory(() => renderApp({ services: { stories: ['komorebi'] } }))
    expect(screen.queryByRole('button', { name: 'ストーリーを変える' })).not.toBeInTheDocument()
    expect(startDialog()).not.toHaveTextContent('こもれび町')
  })

  it('準備中のストーリーが保存されていたら、こもれび町に戻す', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', story: 'apartment', cpu })
    await openStory(renderApp)
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('一覧には 1 人目の顔を必ず出し、まだ開いていない相手は「？」にする', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    const [first, second] = STORIES['girls-school'].members
    localStorage.setItem(
      'shogi_story_progress_v1',
      JSON.stringify({ komorebi: [], 'girls-school': [first.id] })
    )
    await openStory(renderAll)
    await click('ストーリーを変える')
    const card = (name: RegExp) => screen.getByRole('button', { name })
    const images = (name: RegExp) =>
      Array.from(card(name).querySelectorAll('img'), (image) => image.getAttribute('src'))
    expect(images(/こもれび町/)).toEqual([expect.stringContaining('fuuta')])
    expect(within(card(/こもれび町/)).getAllByText('？')).toHaveLength(2)
    expect(images(/澄浜女子高校の文化祭/)).toEqual([
      expect.stringContaining(first.id),
      expect.stringContaining(second.id)
    ])
    expect(within(card(/澄浜女子高校の文化祭/)).getAllByText('？')).toHaveLength(1)
  })

  it('選ぶと、相手がそのストーリーの 1 人目に替わり、一覧も入れ替わる', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    await openStory(renderAll)
    await pickStory(/澄浜女子高校の文化祭/)
    expect(startDialog()).toHaveTextContent('海の見える学校の、将棋対決の会場')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('てまり')
    await click('相手を変える')
    const picker = screen.getByRole('dialog', { name: '相手を選ぶ' })
    expect(picker).toHaveTextContent('澄浜女子高校の文化祭。勝つと、次の相手が開きます。')
    expect(picker).toHaveTextContent('全 37 人')
    expect(picker).not.toHaveTextContent('フウタ')
  })

  it('ストーリーを選んでも、始めずに戻れば、何も変わらない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    await openStory(renderAll)
    await click('ストーリーを変える')
    await click('戻る')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
    await pickStory(/古いアパート/)
    await click('戻る')
    expect(saved('shogi_game_settings_v1').story ?? 'komorebi').toBe('komorebi')
    await startMode('story')
    expect(screen.getByText('フウタ（レベル 1）')).toBeInTheDocument()
  })

  it('進みはストーリーごとに別で、記録にはストーリーと人物を残さない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu })
    await openStory(renderAll)
    await pickStory(/澄浜女子高校の文化祭/)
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
    const { unmount } = await openStory(renderAll)
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('カクロウ')
    await click('相手を変える')
    await click('進行をリセット')
    await click('リセットする')

    expect(screen.getAllByRole('dialog')).toEqual([startDialog()])
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
    expect(saved('shogi_story_progress_v1')).toEqual({ ...wins, komorebi: [] })
    unmount()
    await openStory(renderAll)
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('フウタ')
  })

  it('対局の途中に、別のタブでリセットしたら、開いていない相手への勝ちは、進行に数えない', async () => {
    useSettings({ opponent: 'cpu', mode: 'story', cpu: { ...cpu, character: 'kakurou' } })
    localStorage.setItem(
      'shogi_story_progress_v1',
      JSON.stringify({ komorebi: ['fuuta', 'nodoka', 'chikusa'] })
    )
    await openStory(renderAll)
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

  it('観戦でも選べて、先手と後手の人物が入れ替わる', async () => {
    useSettings({ opponent: 'watch', mode: 'story' })
    const wins = { komorebi: ['fuuta'], apartment: [STORIES.apartment.members[0].id] }
    localStorage.setItem('shogi_story_progress_v1', JSON.stringify(wins))
    renderAll()
    await pickMode('watch')
    await pickStory(/古いアパート/)
    const sente = screen.getByLabelText('先手の相手')
    expect(within(sente).getByRole('option', { name: /^まゆ/ })).toBeInTheDocument()
    expect(within(sente).queryByRole('option', { name: /^フウタ/ })).not.toBeInTheDocument()
  })
})

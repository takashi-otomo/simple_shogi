import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { NOTHING_HIDDEN } from './domain/cpu/cast'
import { STORIES } from './domain/cpu/story'
import { characterText } from './presentation/cpuCharacters'
import { fakeBoard } from './test/bulletin'
import { pickMode, setupDialog, startMode, switchMode } from './test/playMode'
import { renderApp } from './test/renderApp'
import { saveWinsUpTo } from './test/storyProgress'

const { members } = STORIES.komorebi
const [first, second, third] = members
const nameOf = (member: (typeof members)[number]) => characterText(member).name
const hide = (...ids: string[]) => ({ stories: [], members: ids.map((id) => `komorebi/${id}`) })
const useWins = (...ids: string[]) =>
  localStorage.setItem('shogi_story_progress_v1', JSON.stringify({ komorebi: ids }))
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const cpu = { choose: async () => 'resign' as const }

describe('運営が外したストーリーと人物（#506）', () => {
  afterEach(() => localStorage.clear())

  it('最初の人を外すと、次の人が最初の相手になり、一覧にも出ない', async () => {
    renderApp({ services: { notices: fakeBoard({ hidden: hide(first.id) }) } })
    const picker = screen.getByRole('dialog', { name: '遊び方を選ぶ' })
    await waitFor(() => expect(picker).toHaveTextContent(`最初の相手：${nameOf(second)}`))
    await pickMode('story')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent(nameOf(second))
    await click('相手を変える')
    const list = screen.getByRole('dialog', { name: '相手を選ぶ' })
    expect(list).toHaveTextContent(`全 ${members.length - 1} 人`)
    expect(list).not.toHaveTextContent(nameOf(first))
  })

  it('読み終わるまでも、前に外したものは出さない', () => {
    const notices = { ...fakeBoard({}, hide(first.id)), load: async () => null }
    renderApp({ services: { notices } })
    expect(screen.getByRole('dialog', { name: '遊び方を選ぶ' })).not.toHaveTextContent(
      nameOf(first)
    )
  })

  it('勝つと、外した人を飛ばして次の相手が開く', async () => {
    localStorage.setItem(
      'shogi_game_settings_v1',
      JSON.stringify({ opponent: 'cpu', mode: 'story', cpu: { side: 'sente' } })
    )
    const hidden = hide(second.id)
    renderApp({ services: { cpu, notices: fakeBoard({ hidden }, hidden) } })
    await startMode('story')
    await click(/７七/)
    await click(/^７六/)
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    expect(
      await within(dialog).findByRole('button', { name: `${nameOf(third)}と対局する` })
    ).toBeInTheDocument()
  })

  it('こもれび町を外すと、文化祭の相手が選ばれている', async () => {
    const hidden = { stories: ['komorebi'], members: [] }
    renderApp({ services: { notices: fakeBoard({ hidden }, hidden) } })
    await pickMode('story')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent('てまり')
    expect(screen.queryByRole('button', { name: 'ストーリーを変える' })).not.toBeInTheDocument()
  })

  it('勝った相手が全員外れていると、対 CPU 戦は選べない。戻すと、また選べる', async () => {
    useWins(first.id)
    const { unmount } = renderApp({
      services: { notices: fakeBoard({ hidden: hide(first.id) }, hide(first.id)) }
    })
    await pickMode('cpu')
    expect(setupDialog('cpu')).toHaveTextContent('ストーリーで 1 人に勝つと')
    unmount()
    renderApp({ services: { notices: fakeBoard({}, NOTHING_HIDDEN) } })
    await pickMode('cpu')
    await click('相手を変える')
    expect(screen.getByRole('dialog', { name: '相手を選ぶ' })).toHaveTextContent(nameOf(first))
  })

  it('観戦の選択肢にも出ない', async () => {
    saveWinsUpTo()
    renderApp({ services: { notices: fakeBoard({ hidden: hide(first.id) }, hide(first.id)) } })
    await pickMode('watch')
    const names = within(screen.getByLabelText('先手の相手')).getAllByRole('option')
    expect(names.map((option) => option.textContent).join()).not.toContain(nameOf(first))
    expect(names).toHaveLength(members.length)
  })

  it('指している間に外れても、その対局は続く', async () => {
    let hidden = NOTHING_HIDDEN
    const board = fakeBoard({})
    const notices = { ...board, load: async () => ({ ...(await board.load())!, hidden }) }
    renderApp({ services: { notices, cpu: { choose: () => new Promise<never>(() => {}) } } })
    await startMode('story')
    hidden = hide(first.id)
    await click(/^モード: /)
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: '遊び方を選ぶ' })).toHaveTextContent(nameOf(second))
    )
    await click('閉じる')
    expect(screen.getAllByText(new RegExp(nameOf(first))).length).toBeGreaterThan(0)
    await switchMode('story')
    expect(screen.getByTestId('cpu-profile')).toHaveTextContent(nameOf(second))
  })
})

import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CpuPlayer, CpuRequest } from './application/ports/cpuPlayer'
import { StoryError, type ClaimResult, type StoryReferee } from './application/ports/storyReferee'
import type { UsageEvent } from './application/ports/usage'
import { STORIES } from './domain/cpu/story'
import type { StoryBadges, StoryWins } from './domain/record/storyProgress'
import { pickMode, setupDialog } from './test/playMode'
import { renderApp } from './test/renderApp'

/** 答えを試験の側で決めるサーバーと、すぐ投了する CPU */
function setup(beaten: readonly string[] = [], settings: object = {}) {
  localStorage.setItem(
    'shogi_game_settings_v1',
    JSON.stringify({ opponent: 'cpu', mode: 'story', cpu: { side: 'sente' }, ...settings })
  )
  let wins: StoryWins = { komorebi: beaten }
  let badges: StoryBadges = {}
  const seeds: (string | undefined)[] = []
  const cpu: CpuPlayer = {
    choose: async ({ seed }: CpuRequest, _signal, onThought) => {
      seeds.push(seed)
      onThought?.({ score: null, stoppedAt: 4 })
      return 'resign'
    }
  }
  const begin = vi.fn<StoryReferee['begin']>()
  begin.mockResolvedValue({ ticket: 'ticket-1', seed: 'seed-1', style: null })
  let settle: (result: ClaimResult) => void = () => {}
  const claim = vi.fn<StoryReferee['claim']>(
    () =>
      new Promise((resolve) => {
        settle = resolve
      })
  )
  const report = vi.fn<(event: UsageEvent) => void>()
  const steps = () =>
    report.mock.calls.flatMap(([event]) => (event.name === 'story_step' ? [event.params] : []))
  renderApp({
    services: {
      cpu,
      usage: { enabled: true, report },
      referee: { begin, claim, beyonds: () => ({}), watch: () => () => {} },
      storyProgress: {
        load: () => wins,
        save: () => {},
        loadBadges: () => badges,
        saveBadges: () => {}
      }
    }
  })
  const answer = async (result: ClaimResult) => {
    // 結果の画面は、勝ちを送る前に出ることがある。送る前に答えると、答えが捨てられる
    await waitFor(() => expect(claim).toHaveBeenCalled())
    await act(async () => {
      if (result === 'accepted') {
        const { challenge } = begin.mock.calls[0][0]
        if (challenge) badges = { komorebi: { [challenge]: ['fuuta'] } }
        else wins = { komorebi: [...beaten, 'fuuta'] }
      }
      settle(result)
    })
  }
  return { begin, claim, seeds, answer, steps }
}

const press = () =>
  userEvent.click(within(setupDialog('story')).getByRole('button', { name: '対局を始める' }))
const win = async () => {
  await userEvent.click(screen.getByRole('button', { name: /７七/ }))
  await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
  return screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
}

describe('ストーリーの勝ちを、サーバーで確かめる', () => {
  afterEach(() => localStorage.clear())

  it('券の SEED で指し、認められたら次の相手が開く', async () => {
    const { begin, claim, seeds, answer } = setup()
    await pickMode('story')
    await press()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(begin).toHaveBeenCalledWith({
      story: 'komorebi',
      character: 'fuuta',
      cpuSide: 'gote'
    })
    const dialog = await win()
    expect(seeds).toEqual(['seed-1'])
    expect(await within(dialog).findByText('勝ちを確かめています…')).toBeVisible()
    expect(within(dialog).queryByTestId('opened-opponent')).not.toBeInTheDocument()
    expect(claim).toHaveBeenCalledWith('komorebi', expect.objectContaining({ seed: 'seed-1' }), {
      moves: ['7776'],
      stops: [[1, 4]],
      longer: []
    })

    await answer('accepted')
    expect(await within(dialog).findByTestId('opened-opponent')).toHaveTextContent('ノドカ')
    expect(within(dialog).queryByText('勝ちを確かめています…')).not.toBeInTheDocument()
  })

  it('認められてはじめて届いた段だけを、使われ方として送る', async () => {
    const { answer, steps } = setup()
    await pickMode('story')
    await press()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await win()
    expect(steps()).toEqual([])
    await answer('accepted')
    await waitFor(() => expect(steps()).toEqual([{ story: 'komorebi', step: 'L01' }]))
  })

  it.each<[ClaimResult, RegExp]>([
    ['waiting', /勝ちをまだ記録していません/],
    ['rejected', /記録しませんでした/]
  ])('%s なら、そのことを出し、次の相手は開かない', async (result, text) => {
    const { answer } = setup()
    await pickMode('story')
    await press()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const dialog = await win()
    await within(dialog).findByText('勝ちを確かめています…')
    await answer(result)
    expect(await within(dialog).findByText(text)).toBeVisible()
    expect(within(dialog).queryByTestId('opened-opponent')).not.toBeInTheDocument()
  })

  it('券をもらえなければ始めず、理由を出す。もう一度押せる', async () => {
    const { begin } = setup()
    begin.mockRejectedValueOnce(new StoryError('unreachable'))
    await pickMode('story')
    await press()
    expect(await within(setupDialog('story')).findByRole('alert')).toHaveTextContent(
      'サーバーにつながりません'
    )
    await press()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('待っている間に戻ったら、後から券が届いても始めない', async () => {
    const { begin } = setup()
    let give: (ticket: { ticket: string; seed: string; style: null }) => void = () => {}
    begin.mockReturnValue(
      new Promise((resolve) => {
        give = resolve
      })
    )
    await pickMode('story')
    await press()
    const dialog = within(setupDialog('story'))
    expect(dialog.getByRole('button', { name: '対局を始める' })).toBeDisabled()
    await userEvent.click(dialog.getByRole('button', { name: '戻る' }))
    await act(async () => give({ ticket: 't', seed: 's', style: null }))
    expect(screen.getByRole('dialog', { name: /遊び方/ })).toBeVisible()
  })

  it('負けたあとの再戦でも券をもらい直す。もらえなければ、設定の画面で理由を出す', async () => {
    const { begin } = setup()
    await pickMode('story')
    await press()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const rematch = async () => {
      await userEvent.click(screen.getByRole('button', { name: '投了' }))
      await userEvent.click(
        within(screen.getByRole('dialog')).getByRole('button', { name: /投了/ })
      )
      await userEvent.click(
        await screen.findByRole('button', { name: 'もう一度対局する' }, { timeout: 5000 })
      )
    }
    await rematch()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(begin).toHaveBeenCalledTimes(2)
    expect(begin.mock.calls[1]).toEqual(begin.mock.calls[0])

    begin.mockRejectedValueOnce(new StoryError('unreachable'))
    await rematch()
    expect(await within(setupDialog('story')).findByRole('alert')).toHaveTextContent(
      'サーバーにつながりません'
    )
  })

  it('もう勝った相手とは、サーバーにつながらなくても指せる', async () => {
    const { begin, claim, seeds } = setup(['fuuta', 'nodoka'])
    await pickMode('story')
    begin.mockRejectedValue(new StoryError('unreachable'))
    await userEvent.click(
      within(setupDialog('story')).getByRole('button', { name: '相手を変える' })
    )
    await userEvent.click(screen.getByRole('button', { name: /フウタ/ }))
    await press()
    await win()
    expect(begin).not.toHaveBeenCalled()
    expect(claim).not.toHaveBeenCalled()
    expect(seeds).toEqual([undefined])
  })

  it('駒落ちの縛りは、縛りを伝えて券をもらい、認められたらバッジが着く', async () => {
    const everyone = STORIES.komorebi.members.map(({ id }) => id)
    const { begin, answer } = setup(everyone, {
      challenge: 'handicap',
      cpu: { character: 'fuuta' }
    })
    await pickMode('story')
    await press()
    expect(begin).toHaveBeenCalledWith({
      story: 'komorebi',
      character: 'fuuta',
      cpuSide: 'sente',
      challenge: 'handicap'
    })
    await userEvent.click(await screen.findByRole('button', { name: /３三/ }))
    await userEvent.click(screen.getByRole('button', { name: /^３四/ }))
    const dialog = await screen.findByRole('dialog', { name: 'あなたの勝ち' }, { timeout: 5000 })
    await answer('accepted')
    await waitFor(() => expect(dialog).toHaveTextContent('フウタに、駒落ちのバッジが着きました'))
  })
})

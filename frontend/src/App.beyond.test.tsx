import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StoryReferee } from './application/ports/storyReferee'
import { NO_BEYOND_RECORD, type Beyond, type BeyondRecord } from './domain/record/beyond'
import type { CpuCharacter } from './domain/cpu/character'
import type { CpuLevel } from './domain/cpu/levels'
import { STORIES } from './domain/cpu/story'
import type { Badges } from './domain/record/storyProgress'
import type { Player } from './domain/shogi/types'
import { pickMode, setupDialog } from './test/playMode'
import { renderApp } from './test/renderApp'

const { members } = STORIES.komorebi
const everyone = members.map(({ id }) => id)
const person = (level: CpuLevel, name: string | null = `相手${level}`): CpuCharacter => ({
  story: 'komorebi',
  id: `b${level}`,
  level,
  style: null,
  guest: {
    name,
    choice: '選んだときの文',
    greeting: '始めの文',
    win: '勝った文',
    lose: '負けた文',
    draw: '引き分けの文',
    images: {}
  }
})

interface Setup {
  people?: readonly CpuCharacter[]
  record?: Partial<BeyondRecord>
  badges?: Badges
  character?: string
  challenge?: string
  /** 券をもらったときと、結果を送ったときに変わる様子 */
  onBegin?: Partial<Beyond>
  onClaim?: Partial<Beyond>
  badgesAfter?: Badges
  cpuSide?: Player
}

/** 全員に勝った後の画面。CPU は、すぐ投了する */
async function setup({
  people = [],
  record = {},
  badges = {},
  character = 'fuuta',
  challenge,
  onBegin,
  onClaim,
  badgesAfter = badges,
  cpuSide
}: Setup) {
  localStorage.setItem(
    'shogi_game_settings_v1',
    JSON.stringify({ opponent: 'cpu', mode: 'story', challenge, cpu: { side: 'sente', character } })
  )
  let beyond: Beyond = { people, record: { ...NO_BEYOND_RECORD, ...record } }
  const begin = vi.fn<StoryReferee['begin']>(async () => {
    beyond = { ...beyond, ...onBegin }
    return { ticket: 't', seed: 's', style: null, ...(cpuSide && { cpuSide }) }
  })
  let worn = badges
  const claim = vi.fn<StoryReferee['claim']>(async () => {
    worn = badgesAfter
    beyond = { ...beyond, ...onClaim }
    return 'accepted'
  })
  renderApp({
    services: {
      cpu: { choose: async () => 'resign' },
      random: () => 0,
      referee: { begin, claim, beyonds: () => ({ komorebi: beyond }), watch: () => () => {} },
      storyProgress: {
        load: () => ({ komorebi: everyone }),
        save: () => {},
        loadBadges: () => ({ komorebi: worn }),
        saveBadges: () => {}
      }
    }
  })
  await pickMode('story')
  return { begin, claim }
}

const setupScreen = () => within(setupDialog('story'))
const openPicker = async () => {
  await userEvent.click(setupScreen().getByRole('button', { name: '相手を変える' }))
  return within(screen.getByRole('region', { name: 'この先の相手' }))
}
const press = async () => {
  await userEvent.click(setupScreen().getByRole('button', { name: '対局を始める' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}
const result = (name: string) => screen.findByRole('dialog', { name }, { timeout: 5000 })
/** あなたが先手。1 手指して、CPU に投了させる */
const win = async () => {
  await userEvent.click(screen.getByRole('button', { name: /７七/ }))
  await userEvent.click(screen.getByRole('button', { name: /^７六/ }))
  return within(await result('あなたの勝ち'))
}
const resign = async () => {
  await userEvent.click(screen.getByRole('button', { name: '投了' }))
  await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /投了/ }))
  return within(await result('CPU の勝ち'))
}
const streakOf = (dialog: ReturnType<typeof within>) => dialog.findByTestId('streak-result')

describe('レベル 20 の先の相手', () => {
  afterEach(() => localStorage.clear())

  it('現れる前は、影と条件だけを出し、選べない', async () => {
    await setup({})
    const section = await openPicker()
    expect(section.getAllByText('？？？')).toHaveLength(3)
    expect(section.getByText(/すべてで達人を達成すると/)).toBeVisible()
    expect(section.queryByRole('button')).not.toBeInTheDocument()
  })

  it('現れると選べて、次の相手と最後の相手の条件が分かる', async () => {
    await setup({
      people: [person(21)],
      badges: { master: everyone.slice(0, 21) }
    })
    const section = await openPicker()
    expect(section.getAllByText('前の相手に勝つと現れます')).toHaveLength(2)
    expect(section.getByText(/21 \/ 37 人/)).toBeVisible()
    expect(section.getByText(/0 \/ 3 人/)).toBeVisible()
    await userEvent.click(section.getByRole('button', { name: /相手21/ }))
    const dialog = setupScreen()
    expect(dialog.getByTestId('cpu-profile')).toHaveTextContent('相手21レベル 21・平手')
    expect(dialog.getByRole('radio', { name: '早指し' })).toBeDisabled()
    expect(dialog.getByText('この相手に勝つと、早指しと駒落ちに挑めます')).toBeVisible()
    expect(dialog.queryByLabelText('あなたの手番')).not.toBeInTheDocument()
  })

  it('最後のレベルで達人を達成すると、バッジと現れた相手を 1 つの箱に出す', async () => {
    const rest = everyone.filter((id) => id !== 'miharu')
    await setup({
      badges: { quick: everyone, handicap: everyone, master: rest },
      character: 'miharu',
      challenge: 'master',
      cpuSide: 'sente',
      badgesAfter: { quick: everyone, handicap: everyone, master: everyone },
      onClaim: { people: [person(21)] }
    })
    await press()
    // 駒落ちは上手のあなたから。CPU はすぐ投了する
    await userEvent.click(screen.getByRole('button', { name: /３三/ }))
    await userEvent.click(screen.getByRole('button', { name: /^３四/ }))
    const dialog = within(await result('あなたの勝ち'))
    expect((await dialog.findByTestId('appeared')).parentElement).toContainElement(
      dialog.getByTestId('earned-badge')
    )
    expect(dialog.getByText(/達人を達成したレベル 20 \/ 20/)).toBeVisible()
    expect(dialog.queryByText('Coming soon')).not.toBeInTheDocument()
  })

  it('平手で勝つと、次の相手が現れ、そのまま挑める', async () => {
    const { begin } = await setup({
      people: [person(21)],
      character: 'b21',
      cpuSide: 'gote',
      onClaim: {
        people: [person(21), person(22)],
        record: { ...NO_BEYOND_RECORD, beaten: ['b21'] }
      }
    })
    await press()
    expect(begin.mock.calls[0][0]).toMatchObject({ story: 'komorebi', character: 'b21' })
    expect(screen.getByText('相手21（レベル 21）')).toBeInTheDocument()
    const dialog = await win()
    expect(await dialog.findByTestId('appeared')).toHaveTextContent('レベル 22 に挑めます。')
    await userEvent.click(dialog.getByRole('button', { name: 'この先の相手に挑む' }))
    await waitFor(() => expect(begin).toHaveBeenCalledTimes(2))
    expect(begin.mock.calls[1][0]).toMatchObject({ character: 'b22' })
  })

  it('勝った相手には縛りで挑め、バッジが着く', async () => {
    const beaten = ['b21']
    const { begin } = await setup({
      people: [person(21), person(22)],
      record: { beaten },
      character: 'b21',
      challenge: 'quick',
      cpuSide: 'gote',
      onClaim: { record: { ...NO_BEYOND_RECORD, beaten, badges: { quick: beaten } } }
    })
    expect(setupScreen().getByRole('radio', { name: '早指し' })).toBeChecked()
    expect(setupScreen().getByRole('radio', { name: '達人' })).toBeDisabled()
    await press()
    expect(begin.mock.calls[0][0]).toMatchObject({ character: 'b21', challenge: 'quick' })
    const dialog = await win()
    expect(await dialog.findByText('相手21に、早指しのバッジが着きました')).toBeVisible()
    expect(dialog.queryByTestId('appeared')).not.toBeInTheDocument()
  })

  it('まだ勝っていない相手を選ぶと、縛りは普通に戻る', async () => {
    const { begin } = await setup({
      people: [person(21)],
      character: 'b21',
      challenge: 'quick',
      cpuSide: 'gote'
    })
    await press()
    expect(begin.mock.calls[0][0]).not.toHaveProperty('challenge')
  })

  describe('最後の相手', () => {
    const last = (streak: number): Setup => ({
      people: [person(24, null)],
      record: { streak },
      character: 'b24',
      cpuSide: 'gote',
      onBegin: { people: [person(24)] }
    })

    it('縛りはなく、連勝の数を出す。始めると名乗る', async () => {
      await setup(last(1))
      const dialog = setupScreen()
      expect(dialog.getByTestId('cpu-profile')).toHaveTextContent('？？？レベル 24・平手')
      expect(dialog.queryByRole('radio', { name: '早指し' })).not.toBeInTheDocument()
      expect(dialog.getByText('平手で、続けて 3 回勝つ')).toBeVisible()
      expect(dialog.getByText('1 連勝中')).toBeVisible()
      await press()
      expect(screen.getByText('相手24（レベル 24）')).toBeInTheDocument()
    })

    it('勝つと連勝が増え、続けて次の対局を始められる', async () => {
      const { begin } = await setup({
        ...last(1),
        onClaim: { record: { ...NO_BEYOND_RECORD, streak: 2 } }
      })
      await press()
      const dialog = await win()
      expect(await streakOf(dialog)).toHaveTextContent('2 連勝中あと 1 勝です。')
      await userEvent.click(dialog.getByRole('button', { name: '3 局目を始める' }))
      await waitFor(() => expect(begin).toHaveBeenCalledTimes(2))
    })

    it('負けると 0 に戻る。負けは送らない', async () => {
      const { claim } = await setup(last(2))
      await press()
      const dialog = await resign()
      expect(await streakOf(dialog)).toHaveTextContent('連勝は 0 に戻りました')
      expect(dialog.getByRole('button', { name: 'もう一度挑む' })).toBeVisible()
      expect(claim).not.toHaveBeenCalled()
    })

    it('3 回続けて勝つと名人になり、対局を振り返れる', async () => {
      await setup({
        ...last(2),
        onClaim: { record: { ...NO_BEYOND_RECORD, beaten: ['b24'], streak: 3 } }
      })
      await press()
      const dialog = await win()
      expect(await streakOf(dialog)).toHaveTextContent('名人になりました。')
      await act(async () => userEvent.click(dialog.getByRole('button', { name: '対局を振り返る' })))
      expect(await screen.findByRole('dialog', { name: /再生|振り返/ })).toBeVisible()
    })
  })

  it('勝って話が増えると、結果に知らせ、「遊び方」で読める', async () => {
    const reading = {
      facts: [],
      stories: [{ title: '見出し', text: '話' }],
      ties: [],
      hasMore: true
    }
    await setup({
      people: [person(21)],
      character: 'b21',
      cpuSide: 'gote',
      onClaim: {
        people: [person(21), person(22)],
        record: { ...NO_BEYOND_RECORD, beaten: ['b21'] },
        readings: { b21: reading }
      }
    })
    await press()
    const dialog = await win()
    expect(
      await dialog.findByText('相手21の話が増えました。「遊び方」の「人物」で読めます。')
    ).toBeVisible()
    await userEvent.click(dialog.getByRole('button', { name: '盤面を見る' }))
    await userEvent.click(screen.getByRole('button', { name: '遊び方' }))
    await userEvent.click(
      within(screen.getByRole('list', { name: 'この先の相手' })).getByRole('button', {
        name: /相手21/
      })
    )
    expect(screen.getByText('話')).toBeVisible()
  })

  it('もう聞いた話だけなら、結果に知らせない', async () => {
    const readings = { b21: { facts: [], stories: [], ties: [], hasMore: true } }
    await setup({
      people: [person(21), person(22)],
      record: { beaten: ['b21'] },
      character: 'b21',
      cpuSide: 'gote',
      onBegin: { readings },
      onClaim: { readings: structuredClone(readings) }
    })
    await press()
    const dialog = await win()
    await waitFor(() => expect(dialog.queryByText(/確かめています/)).not.toBeInTheDocument())
    expect(dialog.queryByText(/話が増えました/)).not.toBeInTheDocument()
  })
})

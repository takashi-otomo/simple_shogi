import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { CpuCharacter } from '../domain/cpu/character'
import type { CpuLevel } from '../domain/cpu/levels'
import { STORIES } from '../domain/cpu/story'
import { NO_BEYOND_RECORD, type Beyond, type Reading } from '../domain/record/beyond'
import { GuideDialog } from './GuideDialog'

const story = STORIES.komorebi
const beaten = story.members.map(({ id }) => id)
const MORE = 'まだ、聞いていない話があるようです。'

const person = (level: CpuLevel, name: string | null = `相手${level}`): CpuCharacter => ({
  story: 'komorebi',
  id: `b${level}`,
  level,
  style: null,
  guest: { name, choice: '', greeting: '', win: '', lose: '', draw: '', images: {} }
})
const reading = (change: Partial<Reading> = {}): Reading => ({
  facts: [],
  stories: [],
  ties: [],
  hasMore: false,
  ...change
})

const openGuide = (beyond?: Partial<Beyond>) =>
  render(
    <GuideDialog
      open
      onClose={vi.fn()}
      people={{
        story,
        beaten,
        beyond: beyond && { record: NO_BEYOND_RECORD, people: [], ...beyond }
      }}
    />
  )
const beyondList = () => within(screen.getByRole('list', { name: 'この先の相手' }))
const choose = async (name: string) => {
  await userEvent.click(beyondList().getByRole('button', { name: new RegExp(name) }))
  return within(screen.getByRole('group', { name: `${name}の紹介` }))
}

describe('遊び方の「人物」の、この先の相手', () => {
  it('1 人目が現れるまでは、あることも書かない', () => {
    openGuide({})
    expect(screen.queryByText('この先の相手')).not.toBeInTheDocument()
  })

  it('現れた相手だけを選べる。最後の 1 人は、レベルも書かない', () => {
    openGuide({ people: [person(21)] })
    const cards = beyondList().getAllByRole('listitem')
    expect(cards).toHaveLength(4)
    expect(beyondList().getAllByRole('button')).toHaveLength(1)
    expect(cards[1]).toHaveTextContent('？？？レベル 22')
    expect(cards[3]).toHaveTextContent(/^？？？$/)
  })

  it('まだ勝っていない相手は、話があることだけを知らせる', async () => {
    openGuide({ people: [person(21)] })
    const profile = await choose('相手21')
    expect(profile.getByText('レベル 21・平手')).toBeVisible()
    expect(profile.getByText(MORE)).toBeVisible()
  })

  it('届いた項目を並べ、空の欄は、読み上げで空と分かるようにする', async () => {
    openGuide({
      people: [person(21)],
      readings: {
        b21: reading({
          fullName: '氏名21',
          facts: [
            { term: '項目1', text: '文1' },
            { term: '項目2', text: null }
          ],
          hasMore: true
        })
      }
    })
    const profile = await choose('相手21')
    expect(profile.getByText('氏名21')).toBeVisible()
    expect(profile.getByText('項目1').nextElementSibling).toHaveTextContent('文1')
    expect(profile.getByLabelText('空欄')).toBeInTheDocument()
    expect(profile.getByText(MORE)).toBeVisible()
    expect(profile.queryByText('つながり')).not.toBeInTheDocument()
  })

  it('話・つながり・棋譜が届くと足し、棋譜を並べられる', async () => {
    openGuide({
      people: [person(21)],
      readings: {
        b21: reading({
          stories: [{ title: '見出し1', text: '話1' }],
          ties: ['関係1'],
          kifu: { title: '見出し2', firstPly: 1, moves: ['7776'], hasGap: true }
        })
      }
    })
    const profile = await choose('相手21')
    expect(profile.getByText('見出し1')).toBeVisible()
    expect(profile.getByText('話1')).toBeVisible()
    expect(profile.getByText('関係1')).toBeVisible()
    expect(profile.getByText('1 手')).toBeVisible()
    expect(profile.queryByText(MORE)).not.toBeInTheDocument()
    const play = profile.getByRole('button', { name: '棋譜を並べる' })
    await userEvent.click(play)
    const replay = screen.getByRole('dialog', { name: '見出し2' })
    await userEvent.keyboard('{Escape}')
    expect(replay).not.toBeInTheDocument()
    // 遊び方は開いたまま、押した所に戻る
    expect(screen.getByRole('dialog', { name: '遊び方' })).toBeInTheDocument()
    expect(play).toHaveFocus()
  })

  it('町の人物にも、届いた話を足す', async () => {
    const { id } = story.members.at(-1)!
    openGuide({
      people: [person(21)],
      readings: { [id]: reading({ stories: [{ title: '見出し3', text: '話3' }], ties: ['関係3'] }) }
    })
    const cards = within(screen.getByRole('list', { name: '人物の一覧' })).getAllByRole('button')
    await userEvent.click(cards.at(-1)!)
    expect(screen.getByText('話3')).toBeVisible()
    expect(screen.getByText('関係3')).toBeVisible()
  })
})

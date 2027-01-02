import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { Characters } from './Characters'
import { GuideDialog } from './GuideDialog'

const story = STORIES.komorebi
const ids = story.members.map(({ id }) => id)
const openGuide = (beaten: readonly string[] = []) => {
  render(<GuideDialog open onClose={vi.fn()} people={{ story, beaten }} />)
  return screen.getByRole('list', { name: '人物の一覧' })
}

describe('遊び方の「人物」', () => {
  it('舞台を紹介し、開いた相手だけを選べる。ほかは「？？？」にする', () => {
    const list = openGuide()
    expect(screen.getByRole('heading', { level: 3, name: '人物' })).toBeInTheDocument()
    expect(screen.getByText(/となり同士で暮らす小さな町/)).toBeInTheDocument()
    expect(within(list).getAllByRole('listitem')).toHaveLength(story.members.length)
    expect(within(list).getAllByRole('button')).toHaveLength(1)
    expect(within(list).getByRole('button', { name: /フウタ/ })).toBeInTheDocument()
    expect(within(list).getAllByText('？？？')).toHaveLength(story.members.length - 1)
    // 何も選んでいないうちは、紹介を出さない
    expect(screen.queryByText('折原 フウタ（おりはら ふうた）')).not.toBeInTheDocument()
  })

  it('道場の絵を出す。千代は、開いてから壁の前に立つ', () => {
    const { rerender } = render(
      <GuideDialog open onClose={vi.fn()} people={{ story, beaten: [] }} />
    )
    const before = screen.getByRole('img', { name: 'こもれび町の道場。壁に名札が並んでいる' })
    expect(before.querySelectorAll('img')).toHaveLength(1)
    rerender(<GuideDialog open onClose={vi.fn()} people={{ story, beaten: ids }} />)
    const after = screen.getByRole('img', {
      name: 'こもれび町の道場。壁に名札が並び、その前に千代が立っている'
    })
    expect(after.querySelectorAll('img')).toHaveLength(2)
  })

  it('絵のないストーリーでは、舞台の絵を出さない', () => {
    render(
      <GuideDialog open onClose={vi.fn()} people={{ story: STORIES['girls-school'], beaten: [] }} />
    )
    expect(screen.queryByRole('img', { name: /道場/ })).not.toBeInTheDocument()
  })

  it('写真のストーリーだけ、人物が架空で、写真が画像生成であることを知らせる', () => {
    const profiles = {
      setting: '海の見える町の高校。',
      characters: {},
      relations: [],
      workTerm: '立場',
      namesInText: false
    } as const
    const props = { beaten: [], profiles, selectedId: null, onSelect: vi.fn(), onPlay: vi.fn() }
    const notice = '人物は架空です。写真は画像生成で作りました。'
    const { rerender } = render(<Characters story={STORIES['girls-school']} {...props} />)
    expect(screen.getByText(notice)).toBeInTheDocument()
    rerender(<Characters story={story} {...props} />)
    expect(screen.queryByText(notice)).not.toBeInTheDocument()
  })

  it('選んだ人の紹介を出し、見出しへ移る。一覧へ戻ると、選んだ人に戻る', async () => {
    const list = openGuide()
    const card = within(list).getByRole('button', { name: /フウタ/ })
    await userEvent.click(card)
    expect(card).toHaveAttribute('aria-pressed', 'true')
    const heading = screen.getByRole('heading', { level: 4, name: 'フウタ' })
    expect(heading).toHaveFocus()
    expect(screen.getByText('折原 フウタ（おりはら ふうた）')).toBeInTheDocument()
    for (const term of ['仕事', '年齢', '将棋を始めたきっかけ', '好きなもの', '苦手なもの']) {
      expect(screen.getByText(term)).toBeInTheDocument()
    }
    await userEvent.click(screen.getByRole('button', { name: '人物一覧へ戻る' }))
    expect(card).toHaveFocus()
  })

  it('開いていない相手の名前は、紹介の文にも、つながりにも出さない', async () => {
    const list = openGuide()
    await userEvent.click(within(list).getByRole('button', { name: /フウタ/ }))
    const profile = screen.getByRole('group', { name: 'フウタの紹介' })
    expect(profile).toHaveTextContent('？？？に見つけられて')
    expect(profile).toHaveTextContent('育ての親と子：？？？')
    expect(document.body).not.toHaveTextContent('千代')
  })

  it('相手が開くと、つながりに名前を出す', async () => {
    const list = openGuide(ids)
    expect(within(list).getAllByRole('button')).toHaveLength(story.members.length)
    await userEvent.click(within(list).getByRole('button', { name: /フウタ/ }))
    expect(screen.getByRole('group', { name: 'フウタの紹介' })).toHaveTextContent(
      '育ての親と子：千代'
    )
  })

  it('目次の「人物」は、紹介を読んでいる間も今の場所になる', async () => {
    const list = openGuide()
    await userEvent.click(within(list).getByRole('button', { name: /フウタ/ }))
    const toc = screen.getByRole('navigation', { name: '目次' })
    expect(within(toc).getByRole('link', { name: '人物' })).toHaveAttribute(
      'aria-current',
      'location'
    )
  })

  it('文化祭でも読める。ふつうの文は伏せ字にせず、開いていない相手はつながりにも出さない', async () => {
    const festival = STORIES['girls-school']
    const beaten = festival.members.slice(0, 17).map(({ id }) => id)
    render(<GuideDialog open onClose={vi.fn()} people={{ story: festival, beaten }} />)
    const list = screen.getByRole('list', { name: '人物の一覧' })
    await userEvent.click(within(list).getByRole('button', { name: /リン/ }))
    const lin = screen.getByRole('group', { name: 'リンの紹介' })
    expect(lin).toHaveTextContent('対局のあとに')
    expect(within(lin).getByText('立場')).toBeInTheDocument()
    await userEvent.click(within(list).getByRole('button', { name: /てまり/ }))
    expect(screen.getByRole('group', { name: 'てまりの紹介' })).toHaveTextContent(
      '仲良し 3 人組：？？？・すみれ'
    )
  })

  it('紹介の文がまだないストーリーでは、章を出さない', () => {
    render(<GuideDialog open onClose={vi.fn()} people={{ story: STORIES.apartment, beaten: [] }} />)
    expect(screen.queryByRole('heading', { level: 3, name: '人物' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '人物' })).not.toBeInTheDocument()
  })
})

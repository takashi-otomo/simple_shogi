import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { STORIES } from '../domain/cpu/story'
import { characterText } from '../presentation/cpuCharacters'
import { CharacterPicker } from './CharacterPicker'

const story = STORIES.komorebi
const ids = story.members.map(({ id }) => id)

function renderPicker(beaten: readonly string[]) {
  const onSelect = vi.fn()
  const onReset = vi.fn()
  const { container } = render(
    <CharacterPicker
      selected={ids[beaten.length]}
      story={story}
      beaten={beaten}
      onSelect={onSelect}
      onReset={onReset}
      onBack={vi.fn()}
    />
  )
  return { onSelect, onReset, container }
}

describe('CharacterPicker', () => {
  it('写真のストーリーでは、人物が架空で、写真が画像生成であることを知らせる', () => {
    const festival = STORIES['girls-school']
    render(
      <CharacterPicker
        selected={festival.members[0].id}
        story={festival}
        beaten={[]}
        onSelect={vi.fn()}
        onReset={vi.fn()}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByText(/人物は架空です。写真は画像生成で作りました。$/)).toBeVisible()
  })

  it('対 CPU 戦では、勝った相手だけを並べ、リセットは出さない', () => {
    render(
      <CharacterPicker
        selected={ids[1]}
        story={story}
        beaten={ids.slice(0, 2)}
        onlyBeaten
        onSelect={vi.fn()}
        onReset={vi.fn()}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByText(/勝った相手 2 人から選べます/)).toBeVisible()
    expect(screen.getByRole('button', { name: /フウタ/ })).toBeVisible()
    expect(screen.getByRole('button', { pressed: true })).toHaveTextContent('ノドカ')
    expect(screen.queryByRole('button', { name: /^まだ開いていない/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '進行をリセット' })).not.toBeInTheDocument()
  })

  it('勝った相手と次の相手に印を付け、次の相手が選ばれている', () => {
    renderPicker(ids.slice(0, 3))
    expect(
      screen.getByText('勝つと、次の相手が開きます。3 人に勝ちました（全 37 人）。')
    ).toBeVisible()
    expect(screen.getAllByText('勝ち')).toHaveLength(3)
    expect(screen.getByRole('button', { name: /^次の相手 ?カクロウ/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    )
  })

  it('開いていない相手は押せず、名前・絵・クセを、どこにも出さない', async () => {
    const { onSelect, container } = renderPicker([])
    const locked = screen.getAllByRole('button', { name: /^まだ開いていない相手、レベル \d+$/ })
    expect(locked).toHaveLength(36)
    await userEvent.click(locked[0])
    expect(onSelect).not.toHaveBeenCalled()
    for (const member of story.members.slice(1)) {
      expect(container.innerHTML).not.toContain(characterText(member).name)
      expect(container.innerHTML).not.toContain(member.id)
    }
  })

  it('進行のリセットは、必ず確認する。はじめは「キャンセル」が選ばれている', async () => {
    const { onReset } = renderPicker(ids.slice(0, 3))
    const reset = screen.getByRole('button', { name: '進行をリセット' })
    await userEvent.click(reset)
    const confirm = screen.getByRole('dialog', { name: '進行をリセットしますか？' })
    expect(confirm).toHaveTextContent(
      '「こもれび町」で 3 人に勝った記録と、着いたバッジを消し、1 人目からやり直します。元に戻せません。対局履歴と達成は、そのまま残ります。'
    )
    const cancel = within(confirm).getByRole('button', { name: 'キャンセル' })
    expect(cancel).toHaveFocus()
    await userEvent.click(cancel)
    expect(confirm).not.toBeInTheDocument()
    expect(onReset).not.toHaveBeenCalled()
    expect(reset).toHaveFocus()

    await userEvent.click(reset)
    await userEvent.click(screen.getByRole('button', { name: 'リセットする' }))
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('進行がなければ、リセットを押せない', () => {
    renderPicker([])
    expect(screen.getByRole('button', { name: '進行をリセット' })).toBeDisabled()
  })

  it('縛りでは、条件と着いたバッジを出し、おまかせとリセットは出さない', async () => {
    const onSelect = vi.fn()
    render(
      <CharacterPicker
        selected="miharu"
        story={story}
        beaten={ids}
        challenge="handicap"
        badges={{ quick: ['miharu'], handicap: ['fuuta'] }}
        onSelect={onSelect}
        onReset={vi.fn()}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByText(/勝つと、その人物にバッジが着きます/)).toBeVisible()
    const miharu = screen.getByRole('button', { name: /ミハル/ })
    expect(miharu).toHaveTextContent('レベル 8・二枚落ち')
    expect(within(miharu).getByRole('img', { name: '早指しのバッジ' })).toBeVisible()
    expect(screen.queryByRole('button', { name: /おまかせ|リセット/ })).not.toBeInTheDocument()
    await userEvent.click(miharu)
    expect(onSelect).toHaveBeenCalledWith('miharu')
  })

  it('達人では、バッジが 2 つそろった人物だけを選べ、足りないものと達成したレベルを出す', () => {
    render(
      <CharacterPicker
        selected="miharu"
        story={story}
        beaten={ids}
        challenge="master"
        badges={{ quick: ['miharu', 'fuuta'], handicap: ['miharu'], master: ['miharu'] }}
        onSelect={vi.fn()}
        onReset={vi.fn()}
        onBack={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: /ミハル/ })).toBeEnabled()
    const fuuta = screen.getByRole('button', { name: /フウタ/ })
    expect(fuuta).toBeDisabled()
    expect(fuuta).toHaveTextContent('レベル 1・あと駒落ち')
    expect(screen.getByRole('button', { name: /ナディデ/ })).toHaveTextContent('あと早指し・駒落ち')
    expect(screen.getByText(/達人を達成したレベル 1 \/ 20/)).toBeVisible()
    expect(screen.getByRole('img', { name: /^残りはレベル 1・2・.*7・9・/ })).toBeVisible()
  })

  it('全員に勝つと、次の相手の印がなくなる', () => {
    renderPicker(ids)
    expect(screen.getByText(/^全員に勝ちました（全 37 人）/)).toBeVisible()
    expect(screen.queryByText('次の相手')).not.toBeInTheDocument()
    expect(screen.queryByText('？？？')).not.toBeInTheDocument()
  })
})

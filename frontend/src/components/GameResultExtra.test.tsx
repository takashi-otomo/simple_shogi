import { cleanup, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GameResultExtra } from './GameResultExtra'
import { STORIES } from '../domain/cpu/story'

const story = STORIES.komorebi

describe('GameResultExtra', () => {
  it('新しい達成と、次の相手のすすめを出す', () => {
    render(
      <GameResultExtra
        earned={['win-level-3', 'win-handicap-giver']}
        suggestion={{ kind: 'level', level: 4 }}
        story={story}
      />
    )
    expect(screen.getByText('達成: レベル 3 に初勝利')).toBeInTheDocument()
    expect(screen.getByText('達成: 駒を落とす側（上手）で勝利')).toBeInTheDocument()
    expect(
      screen.getByText('次はレベル 4 のギンタかフリ子に挑戦してみませんか。')
    ).toBeInTheDocument()
  })

  it('そのレベルの人物が 1 人なら、その名前だけを出す', () => {
    render(<GameResultExtra earned={[]} suggestion={{ kind: 'level', level: 10 }} story={story} />)
    expect(screen.getByText('次はレベル 10 の千代に挑戦してみませんか。')).toBeInTheDocument()
    cleanup()
    // レベル 11 からは、まだ人物がいない
    render(<GameResultExtra earned={[]} suggestion={{ kind: 'level', level: 11 }} story={story} />)
    expect(screen.getByText('次はレベル 11 の CPU に挑戦してみませんか。')).toBeInTheDocument()
  })

  it('そのレベルの人物がいないストーリーでは、CPU と書く', () => {
    const empty = { ...story, members: [] }
    render(<GameResultExtra earned={[]} suggestion={{ kind: 'level', level: 4 }} story={empty} />)
    expect(screen.getByText('次はレベル 4 の CPU に挑戦してみませんか。')).toBeInTheDocument()
  })

  it('駒落ちのすすめ', () => {
    render(
      <GameResultExtra
        earned={[]}
        suggestion={{ kind: 'handicap', handicap: 'two' }}
        story={story}
      />
    )
    expect(
      screen.getByText('次は、自由対戦の二枚落ち（CPU が駒を落とす）で指してみませんか。')
    ).toBeVisible()
  })

  it('出すものがなければ、何も描かない', () => {
    const { container } = render(<GameResultExtra earned={[]} suggestion={null} story={story} />)
    expect(container).toBeEmptyDOMElement()
  })
})

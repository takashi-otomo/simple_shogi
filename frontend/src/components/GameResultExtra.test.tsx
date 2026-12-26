import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GameResultExtra } from './GameResultExtra'

describe('GameResultExtra', () => {
  it('新しい達成と、次の相手のすすめを出す', () => {
    render(
      <GameResultExtra
        earned={['win-level-3', 'win-handicap-giver']}
        suggestion={{ kind: 'level', level: 4 }}
      />
    )
    expect(screen.getByText('達成: 段階 3 に初勝利')).toBeInTheDocument()
    expect(screen.getByText('達成: 駒を落とす側（上手）で勝利')).toBeInTheDocument()
    expect(screen.getByText('次は段階 4 に挑戦してみませんか。')).toBeInTheDocument()
  })

  it('駒落ちのすすめ', () => {
    render(<GameResultExtra earned={[]} suggestion={{ kind: 'handicap', handicap: 'two' }} />)
    expect(screen.getByText('次は二枚落ち（CPU が駒を落とす）で指してみませんか。')).toBeVisible()
  })

  it('出すものがなければ、何も描かない', () => {
    const { container } = render(<GameResultExtra earned={[]} suggestion={null} />)
    expect(container).toBeEmptyDOMElement()
  })
})

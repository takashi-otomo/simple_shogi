import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { GameResultExtra } from './GameResultExtra'

describe('GameResultExtra', () => {
  it('新しい達成と、自由対戦の次の相手のすすめを出す', () => {
    render(
      <GameResultExtra
        earned={['win-level-3', 'win-handicap-giver']}
        suggestion={{ kind: 'level', level: 4 }}
      />
    )
    expect(screen.getByText('達成: レベル 3 に初勝利')).toBeInTheDocument()
    expect(screen.getByText('達成: 駒を落とす側（上手）で勝利')).toBeInTheDocument()
    expect(screen.getByText('次はレベル 4 の CPU に挑戦してみませんか。')).toBeInTheDocument()
  })

  it('駒落ちのすすめ', () => {
    render(<GameResultExtra earned={[]} suggestion={{ kind: 'handicap', handicap: 'two' }} />)
    expect(screen.getByText('次は、二枚落ち（CPU が駒を落とす）で指してみませんか。')).toBeVisible()
  })

  it('開いた相手の、何人目か・名前・レベル・クセを出す', () => {
    render(<GameResultExtra earned={[]} opened={komorebiMember('nao')} />)
    expect(screen.getByTestId('opened-opponent')).toHaveTextContent(
      '次の相手が開きました（7 人目）ナオレベル 3・飛車が好き'
    )
  })

  it('全員に勝ったことを出す', () => {
    render(<GameResultExtra earned={[]} completed />)
    expect(screen.getByText('全員に勝ちました')).toBeVisible()
  })

  it('負けが続いたら、自由対戦の練習をすすめる', () => {
    render(<GameResultExtra earned={[]} suggestsPractice />)
    expect(screen.getByText('自由対戦で、低い強さや駒落ちの練習もできます。')).toBeVisible()
  })

  it('出すものがなければ、何も描かない', () => {
    const { container } = render(<GameResultExtra earned={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})

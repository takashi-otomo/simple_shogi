import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { komorebiMember } from '../domain/cpu/stories/komorebi'
import { GameResultExtra } from './GameResultExtra'

describe('GameResultExtra', () => {
  it('新しい達成を出す', () => {
    render(<GameResultExtra earned={['win-level-3', 'win-handicap-giver']} />)
    expect(screen.getByText('達成: レベル 3 に初勝利')).toBeInTheDocument()
    expect(screen.getByText('達成: 駒を落とす側（上手）で勝利')).toBeInTheDocument()
  })

  it('開いた相手の、何人目か・名前・レベル・クセを出す', () => {
    render(<GameResultExtra earned={[]} opened={komorebiMember('nao')} />)
    expect(screen.getByTestId('opened-opponent')).toHaveTextContent(
      '次の相手が開きました（7 人目）ナオレベル 3・飛車が好き'
    )
  })

  it('全員に勝ったことを出す', () => {
    render(<GameResultExtra earned={[]} completed />)
    expect(screen.getByText('全員に勝ちました。早指しと駒落ちの縛りに挑めます')).toBeVisible()
  })

  it('負けが続いたら、勝った相手との練習をすすめる', () => {
    render(<GameResultExtra earned={[]} suggestsPractice />)
    expect(screen.getByText('対 CPU 戦で、勝った相手や駒落ちの練習もできます。')).toBeVisible()
  })

  it('出すものがなければ、何も描かない', () => {
    const { container } = render(<GameResultExtra earned={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
